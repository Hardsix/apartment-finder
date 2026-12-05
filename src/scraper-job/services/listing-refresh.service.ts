import { Injectable } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { ApartmentService } from "~/apartment/services/apartment.service";
import { sourceFromUrl } from "~/apartment/services/listing-diff";
import { ScraperJobType } from "../types";
import { jobQueue } from "./job-queue";
import { ScraperService } from "./scraper.service";

/** Stop a run after this many unreadable pages in a row: we're likely blocked. */
const MAX_CONSECUTIVE_FAILURES = 3;

export interface RefreshSummary {
  checked: number;
  unchanged: number;
  priceChanged: number;
  updated: number;
  relisted: number;
  delisted: number;
  failed: number;
  stoppedEarly: boolean;
}

function intFromEnv(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/**
 * Periodically re-reads listings that are already stored, oldest check first,
 * so price changes, edits and removals end up in apartment_history.
 */
@Injectable()
export class ListingRefreshService {
  private running = false;

  constructor(
    private readonly apartments: ApartmentService,
    private readonly scraper: ScraperService
  ) {}

  @Cron("8 * * * *")
  async handleCron() {
    if (process.env.REFRESH_ENABLED === "false") return;
    await jobQueue.add(async () => {
      try {
        await this.refreshBatch();
      } catch (err) {
        console.log(`[refresh - ${new Date()}] run failed: ${err.message}`);
      }
    });
  }

  async refreshBatch(
    batchSize = intFromEnv("REFRESH_BATCH_SIZE", 20),
    minAgeHours = intFromEnv("REFRESH_MIN_AGE_HOURS", 24)
  ): Promise<RefreshSummary> {
    const summary: RefreshSummary = {
      checked: 0,
      unchanged: 0,
      priceChanged: 0,
      updated: 0,
      relisted: 0,
      delisted: 0,
      failed: 0,
      stoppedEarly: false,
    };
    if (this.running) return summary;
    this.running = true;

    try {
      const olderThan = new Date(Date.now() - minAgeHours * 60 * 60 * 1000);
      const due = await this.apartments.findDueForRefresh(olderThan, batchSize);
      let consecutiveFailures = 0;

      for (const apartment of due) {
        if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          summary.stoppedEarly = true;
          break;
        }
        summary.checked++;

        const source = (apartment.source ||
          sourceFromUrl(apartment.url)) as ScraperJobType;
        const result = source
          ? await this.scraper.checkListing(apartment.url, source)
          : ({ outcome: "failed", reason: "unknown source" } as const);

        if (result.outcome === "gone") {
          consecutiveFailures = 0;
          await this.apartments.markDelisted(apartment.id);
          summary.delisted++;
          continue;
        }

        if (
          result.outcome === "ok" &&
          result.data.advertisementCode !== apartment.advertisementCode
        ) {
          // The URL now shows some other ad (redirect); don't mix them up.
          await this.fail(apartment.url, "page shows a different ad");
          await this.apartments.markCheckFailed(apartment.id);
          summary.failed++;
          consecutiveFailures++;
          continue;
        }

        if (result.outcome === "failed") {
          await this.fail(apartment.url, result.reason);
          await this.apartments.markCheckFailed(apartment.id);
          summary.failed++;
          consecutiveFailures++;
          continue;
        }

        consecutiveFailures = 0;
        const { events } = await this.apartments.recordObservation({
          ...result.data,
          url: apartment.url,
        });
        if (events.includes("relisted")) summary.relisted++;
        if (events.includes("price_changed")) summary.priceChanged++;
        else if (events.includes("updated")) summary.updated++;
        else if (events.length === 0) summary.unchanged++;
      }

      console.log(
        `[refresh - ${new Date()}] ${JSON.stringify({ due: due.length, ...summary })}`
      );
      return summary;
    } finally {
      this.running = false;
    }
  }

  private async fail(url: string, reason: string) {
    console.log(`[refresh - ${new Date()}] could not read ${url}: ${reason}`);
  }
}
