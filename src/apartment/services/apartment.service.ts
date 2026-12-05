import * as _ from "lodash";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import {
  DeleteResult,
  FindManyOptions,
  In,
  IsNull,
  MoreThan,
  Repository,
} from "typeorm";
import { Apartment } from "../entities/apartment.entity";
import {
  ApartmentHistory,
  ApartmentHistoryEvent,
} from "../entities/apartment-history.entity";
import {
  diffListing,
  UNTRACKED_FIELDS,
  pickWritable,
  snapshotOf,
  sourceFromUrl,
  toValidDate,
} from "./listing-diff";

@Injectable()
export class ApartmentService {
  constructor(
    @InjectRepository(Apartment) private repository: Repository<Apartment>,
    @InjectRepository(ApartmentHistory)
    private historyRepository: Repository<ApartmentHistory>
  ) {}

  async create(apartment: Partial<Apartment>): Promise<Apartment> {
    return this.repository.save(apartment);
  }

  async update(id: string, apartment: Partial<Apartment>): Promise<Apartment> {
    await this.repository.update(id, apartment);
    return this.findOne(id);
  }

  async save(apartment: Apartment): Promise<Apartment> {
    return this.repository.save(apartment, {});
  }

  /**
   * Stores one reading of a listing. Creates it if unknown; otherwise updates
   * the current row and appends to apartment_history when something changed.
   */
  async recordObservation(
    incoming: Partial<Apartment>,
    observedAt: Date = new Date()
  ): Promise<{
    apartment: Apartment;
    isNewEntity: boolean;
    events: ApartmentHistoryEvent[];
  }> {
    const data = pickWritable(incoming);
    const publishedAt = toValidDate(incoming.publishedAt);
    const existing = await this.findExistingApartment(data);

    if (!existing) {
      return this.repository.manager.transaction(async (em) => {
        const apartment = await em.save(
          Apartment,
          em.create(Apartment, {
            ...data,
            source: data.source || sourceFromUrl(data.url),
            publishedAt,
            firstSeenAt: observedAt,
            lastSeenAt: observedAt,
            lastCheckedAt: observedAt,
            lastChangedAt: observedAt,
            checkFailures: 0,
          })
        );
        await em.save(
          ApartmentHistory,
          em.create(ApartmentHistory, {
            apartmentId: apartment.id,
            eventType: "created",
            observedAt,
            priceEuros: apartment.priceEuros,
            snapshot: snapshotOf(apartment),
          })
        );
        return { apartment, isNewEntity: true, events: ["created"] };
      });
    }

    const changes = diffListing(existing, data);
    const hasChanges = _.size(changes) > 0;
    const patch: Partial<Apartment> = {
      ..._.mapValues(changes, (change) => change.to),
      lastSeenAt: observedAt,
      lastCheckedAt: observedAt,
      delistedAt: null,
      checkFailures: 0,
    };
    if (hasChanges) {
      patch.lastChangedAt = observedAt;
    }
    for (const field of UNTRACKED_FIELDS) {
      if (data[field] !== undefined && !_.isEqual(data[field], existing[field])) {
        (patch as any)[field] = data[field];
      }
    }
    if (!existing.source) {
      patch.source = data.source || sourceFromUrl(data.url || existing.url);
    }
    if (publishedAt) {
      if (!existing.publishedAt) {
        patch.publishedAt = publishedAt;
      } else if (
        publishedAt > existing.publishedAt &&
        (!existing.siteUpdatedAt || publishedAt > existing.siteUpdatedAt)
      ) {
        // The site shows a later date than the one we first saw: the ad was
        // renewed or edited.
        patch.siteUpdatedAt = publishedAt;
      }
    }

    const events: ApartmentHistoryEvent[] = [];
    if (existing.delistedAt) events.push("relisted");
    if (hasChanges) {
      events.push(changes.priceEuros ? "price_changed" : "updated");
    }

    return this.repository.manager.transaction(async (em) => {
      await em.update(Apartment, existing.id, patch);
      const apartment = await em.findOne(Apartment, {
        where: { id: existing.id },
      });
      for (const eventType of events) {
        const isChange = eventType !== "relisted";
        await em.save(
          ApartmentHistory,
          em.create(ApartmentHistory, {
            apartmentId: existing.id,
            eventType,
            observedAt,
            priceEuros: apartment.priceEuros,
            previousPriceEuros:
              eventType === "price_changed" ? existing.priceEuros : undefined,
            changes: isChange ? changes : undefined,
            snapshot: snapshotOf(apartment),
          })
        );
      }
      return { apartment, isNewEntity: false, events };
    });
  }

  /** Kept for existing callers; same as recordObservation. */
  async saveWithSoftEqual(apartment: Partial<Apartment>) {
    return this.recordObservation(apartment);
  }

  /** The site says the listing no longer exists. */
  async markDelisted(id: string, observedAt: Date = new Date()): Promise<void> {
    const existing = await this.findOne(id);
    if (!existing) return;
    await this.repository.manager.transaction(async (em) => {
      await em.update(Apartment, id, {
        lastCheckedAt: observedAt,
        checkFailures: 0,
        ...(existing.delistedAt ? {} : { delistedAt: observedAt }),
      });
      if (!existing.delistedAt) {
        await em.save(
          ApartmentHistory,
          em.create(ApartmentHistory, {
            apartmentId: id,
            eventType: "delisted",
            observedAt,
            priceEuros: existing.priceEuros,
            snapshot: snapshotOf({ ...existing, delistedAt: observedAt }),
          })
        );
      }
    });
  }

  /** We tried to read the listing and could not tell what state it is in. */
  async markCheckFailed(
    id: string,
    observedAt: Date = new Date()
  ): Promise<void> {
    await this.repository.update(id, {
      lastCheckedAt: observedAt,
      checkFailures: () => '"checkFailures" + 1',
    });
  }

  /** Listings not yet delisted that were last checked before `olderThan`. */
  async findDueForRefresh(olderThan: Date, limit: number): Promise<Apartment[]> {
    return this.repository
      .createQueryBuilder("a")
      .where("a.delistedAt IS NULL")
      .andWhere("(a.lastCheckedAt IS NULL OR a.lastCheckedAt < :olderThan)", {
        olderThan,
      })
      .orderBy("a.lastCheckedAt", "ASC", "NULLS FIRST")
      .addOrderBy("a.createdAt", "DESC")
      .take(limit)
      .getMany();
  }

  /** Stored state for a set of ad codes, to tell new listings from known ones. */
  async findKnown(advertisementCodes: string[]): Promise<Partial<Apartment>[]> {
    if (_.isEmpty(advertisementCodes)) return [];
    return this.repository.find({
      where: { advertisementCode: In(advertisementCodes) },
      select: {
        id: true,
        advertisementCode: true,
        url: true,
        priceEuros: true,
        firstSeenAt: true,
        lastSeenAt: true,
        delistedAt: true,
      },
    });
  }

  /** Listings that showed up in results again, unchanged: just note the time. */
  async markSeen(
    advertisementCodes: string[],
    observedAt: Date = new Date()
  ): Promise<number> {
    if (_.isEmpty(advertisementCodes)) return 0;
    const result = await this.repository.update(
      { advertisementCode: In(advertisementCodes), delistedAt: IsNull() },
      { lastSeenAt: observedAt, lastCheckedAt: observedAt, checkFailures: 0 }
    );
    return result.affected || 0;
  }

  /** Everything that happened since `since`, newest first, with the listing. */
  async getEventsSince(since: Date): Promise<ApartmentHistory[]> {
    return this.historyRepository.find({
      where: { observedAt: MoreThan(since) },
      relations: { apartment: true },
      order: { observedAt: "DESC" },
    });
  }

  async getHistory(apartmentId: string): Promise<ApartmentHistory[]> {
    return this.historyRepository.find({
      where: { apartmentId },
      order: { observedAt: "ASC" },
    });
  }

  async findOne(id: string): Promise<Apartment> {
    return this.repository.findOne({ where: { id } });
  }

  async getAll(): Promise<Apartment[]> {
    return this.repository.find();
  }

  async find(options: FindManyOptions<Apartment>): Promise<Apartment[]> {
    const pageOptions = _.pick(options, ['skip', 'take'])

    // const keysOfApartment = <any>keys<Apartment>();
    const filterOptions = {}
    _.forEach(_.keys(options), (key) => {
      if (key === 'skip' || key === 'take' || key === 'pageSize' || key === 'pageNumber') {
        return
      }

      // if (keysOfApartment.indexOf(key) !== -1) {
      filterOptions[key] = options[key]
      // }
    })

    return this.repository.find({
      ...pageOptions,
      where: options.where,
    });
  }

  async delete(apartment: Apartment): Promise<DeleteResult> {
    return this.repository.delete(apartment);
  }

  private async findExistingApartment(
    apartment: Partial<Apartment>
  ): Promise<Apartment> {
    if (apartment.advertisementCode) {
      const sameCodeApts = await this.find({
        where: { advertisementCode: apartment.advertisementCode },
      });
      if (_.size(sameCodeApts) > 0) {
        return sameCodeApts[0];
      }
    }

    if (apartment.url) {
      const sameUrlApts = await this.find({ where: { url: apartment.url } });
      if (_.size(sameUrlApts) > 0) {
        return sameUrlApts[0];
      }
    }

    return null;
  }
}
