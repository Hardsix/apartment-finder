import * as _ from "lodash";
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { Apartment } from "../entities/apartment.entity";
import { ApartmentHistory } from "../entities/apartment-history.entity";
import { ApartmentService } from "../services/apartment.service";

@Controller("apartment")
export class ApartmentController {
  constructor(private readonly apartmentService: ApartmentService) {}

  /**
   * What changed since a point in time: new listings, price changes, edits,
   * removals. `since` is an ISO date; defaults to the last 24 hours.
   */
  @Get("/changes")
  async getChanges(@Query("since") since?: string) {
    const parsed = since ? new Date(since) : undefined;
    const from =
      parsed && !Number.isNaN(parsed.getTime())
        ? parsed
        : new Date(Date.now() - 24 * 60 * 60 * 1000);
    const events = await this.apartmentService.getEventsSince(from);
    return events.map((event) => ({
      eventType: event.eventType,
      observedAt: event.observedAt,
      priceEuros: event.priceEuros,
      previousPriceEuros: event.previousPriceEuros,
      changes: event.changes,
      apartment: _.omit(event.apartment, ["meta"]),
    }));
  }

  /** Which of these ad codes are already stored, and at what price. */
  @Post("/known")
  @HttpCode(200)
  async getKnown(@Body() body: { advertisementCodes: string[] }) {
    return this.apartmentService.findKnown(
      _.map(body?.advertisementCodes, _.toString)
    );
  }

  /** These ad codes were in today's results at the same price as stored. */
  @Post("/seen")
  @HttpCode(200)
  async markSeen(@Body() body: { advertisementCodes: string[] }) {
    const updated = await this.apartmentService.markSeen(
      _.map(body?.advertisementCodes, _.toString)
    );
    return { updated };
  }

  /** Stores many readings at once; one bad item does not fail the rest. */
  @Post("/batch")
  @HttpCode(200)
  async createBatch(@Body() body: { listings: Partial<Apartment>[] }) {
    const results = [];
    for (const listing of body?.listings || []) {
      try {
        const {
          apartment,
          isNewEntity,
          events,
        } = await this.apartmentService.recordObservation(listing);
        results.push({
          advertisementCode: apartment.advertisementCode,
          id: apartment.id,
          isNewEntity,
          events,
        });
      } catch (err) {
        results.push({
          advertisementCode: listing?.advertisementCode,
          error: err.message,
        });
      }
    }
    return results;
  }

  /** The listing's page says it is gone. */
  @Post("/:apartmentId/delisted")
  @HttpCode(200)
  async markDelisted(@Param("apartmentId") apartmentId: string) {
    await this.apartmentService.markDelisted(apartmentId);
    return this.apartmentService.findOne(apartmentId);
  }

  @Get("/:apartmentId")
  async get(@Param("apartmentId") apartmentId: string): Promise<Apartment> {
    const apartment = await this.apartmentService.findOne(apartmentId);
    return apartment;
  }

  @Get("/:apartmentId/history")
  async getHistory(
    @Param("apartmentId") apartmentId: string
  ): Promise<ApartmentHistory[]> {
    return this.apartmentService.getHistory(apartmentId);
  }

  @Get("/")
  async getAll(@Query() query: Record<string, any>): Promise<Apartment[]> {
    const options = {
      skip: 0,
      take: 50,
      ...query,
    }

    const pageSize = Number.parseInt(query.pageSize)
    const pageNumber = Number.parseInt(query.pageNumber)
    if (Number.isInteger(pageSize) || Number.isInteger(pageNumber)) {
      const skip = Number.isInteger(pageNumber) && Number.isInteger(pageSize) ? query.pageNumber * query.pageSize : undefined
      const take = Number.isInteger(pageSize) ? pageSize : undefined

      if (skip !== undefined) {
        options.skip = skip
      }
      if (take !== undefined) {
        options.take = take
      }
    }

    const apartments = await this.apartmentService.find(options);

    return apartments;
  }

  @Post("")
  async create(@Body() apartmentBody: Partial<Apartment>) {
    const apartment = await this.apartmentService.saveWithSoftEqual(
      apartmentBody
    );
    return apartment;
  }
}
