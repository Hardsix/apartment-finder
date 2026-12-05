import { Injectable } from "@nestjs/common";
import * as _ from "lodash";
import { ParsedApartmentData, ScraperJobType } from "../types";
import { IndexScraperService, getApartmentsFromNjuskaloPage } from "./scrapers";
import { extractSingleApartmentDataFromNjuskaloPageContent } from "./scrapers/njuskalo-scraper.service";
import { fetchPageInStealth } from "./stealth-browser.service";

export type ListingCheckResult =
  | { outcome: "ok"; data: ParsedApartmentData }
  | { outcome: "gone" }
  | { outcome: "failed"; reason: string };

function isUsableListing(data: ParsedApartmentData): boolean {
  return (
    !!data &&
    !_.isEmpty(_.trim(data.name)) &&
    !_.isEmpty(_.trim(data.advertisementCode)) &&
    Number.isFinite(data.priceEuros) &&
    data.priceEuros > 0
  );
}

@Injectable()
class ScraperService {
  constructor(private readonly indexScraper: IndexScraperService) {}

  async scrapeApartments(
    name,
    url: string,
    processNewerThan: Date,
    type: ScraperJobType = "njuskalo"
  ): Promise<
    { link: string; data: ParsedApartmentData; publishedAt?: Date }[]
  > {
    if (type === "njuskalo") {
      return await getApartmentsFromNjuskaloPage(name, url, processNewerThan);
    } else if (type === "index") {
      console.log(`Calling index scraper`);
      return await this.indexScraper.extractApartmentsDataFromPage(
        name,
        url,
        processNewerThan
      );
    }

    throw new Error(`Scraper not implemented for type ${type}`);
  }

  /**
   * Re-reads one known listing. Only an explicit 404/410 from the site counts
   * as "gone"; anything we can't read (block page, changed markup, network
   * error) is "failed", so a listing is never marked delisted by mistake.
   */
  async checkListing(
    url: string,
    type: ScraperJobType
  ): Promise<ListingCheckResult> {
    let page: { status?: number; content: string };
    try {
      page = await fetchPageInStealth(url);
    } catch (err) {
      return { outcome: "failed", reason: `fetch error: ${err.message}` };
    }

    if (page.status === 404 || page.status === 410) {
      return { outcome: "gone" };
    }
    if (page.status && page.status >= 400) {
      return { outcome: "failed", reason: `HTTP ${page.status}` };
    }

    let data: ParsedApartmentData;
    try {
      if (type === "njuskalo") {
        data = await extractSingleApartmentDataFromNjuskaloPageContent(
          page.content
        );
      } else if (type === "index") {
        data = await this.indexScraper.extractSingleApartmentDataFromIndexPageContent(
          page.content
        );
      } else {
        return { outcome: "failed", reason: `unknown source ${type}` };
      }
    } catch (err) {
      return { outcome: "failed", reason: `parse error: ${err.message}` };
    }

    if (!isUsableListing(data)) {
      return { outcome: "failed", reason: "page did not contain a listing" };
    }
    return { outcome: "ok", data };
  }
}

export { ScraperService };
