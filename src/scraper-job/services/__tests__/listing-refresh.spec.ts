jest.mock("../stealth-browser.service", () => ({
  fetchPageInStealth: jest.fn(),
  fetchUrlInStealth: jest.fn(),
}));

import * as njuskaloPage from "../scrapers/__tests__/njuskalo-apartment1";
import { fetchPageInStealth } from "../stealth-browser.service";
import { ScraperService } from "../scraper.service";
import { ListingRefreshService } from "../listing-refresh.service";

const fetchMock = fetchPageInStealth as jest.Mock;

describe("ScraperService.checkListing", () => {
  const service = new ScraperService({} as any);

  it("parses a live listing", async () => {
    fetchMock.mockResolvedValueOnce({ status: 200, content: njuskaloPage });
    const result: any = await service.checkListing("u", "njuskalo");
    expect(result.outcome).toBe("ok");
    expect(result.data.advertisementCode).toBe("35136413");
    expect(result.data.priceEuros).toBe(113950);
  });

  it("reports 404 and 410 as gone", async () => {
    fetchMock.mockResolvedValueOnce({ status: 404, content: "" });
    expect(await service.checkListing("u", "njuskalo")).toEqual({ outcome: "gone" });
    fetchMock.mockResolvedValueOnce({ status: 410, content: "" });
    expect(await service.checkListing("u", "njuskalo")).toEqual({ outcome: "gone" });
  });

  it("reports a block page or unreadable page as failed, never gone", async () => {
    fetchMock.mockResolvedValueOnce({ status: 403, content: "denied" });
    expect((await service.checkListing("u", "njuskalo")).outcome).toBe("failed");
    fetchMock.mockResolvedValueOnce({ status: 200, content: "<html>captcha</html>" });
    expect((await service.checkListing("u", "njuskalo")).outcome).toBe("failed");
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    expect((await service.checkListing("u", "njuskalo")).outcome).toBe("failed");
  });
});

describe("ListingRefreshService.refreshBatch", () => {
  function setup(due: any[], results: any[]) {
    const apartments = {
      findDueForRefresh: jest.fn().mockResolvedValue(due),
      markDelisted: jest.fn(),
      markCheckFailed: jest.fn(),
      recordObservation: jest.fn().mockResolvedValue({ events: ["price_changed"] }),
    };
    const scraper = { checkListing: jest.fn() };
    results.forEach((r) => scraper.checkListing.mockResolvedValueOnce(r));
    const service = new ListingRefreshService(apartments as any, scraper as any);
    return { apartments, scraper, service };
  }
  const apt = (n: number) => ({
    id: `id${n}`,
    url: `https://www.njuskalo.hr/nekretnine/oglas-${n}`,
    advertisementCode: `${n}`,
    source: "njuskalo",
  });

  it("records changes, delistings and failures separately", async () => {
    const { apartments, service } = setup(
      [apt(1), apt(2), apt(3), apt(4)],
      [
        { outcome: "ok", data: { advertisementCode: "1", priceEuros: 1 } },
        { outcome: "gone" },
        { outcome: "failed", reason: "HTTP 403" },
        { outcome: "ok", data: { advertisementCode: "999", priceEuros: 1 } },
      ]
    );
    const summary = await service.refreshBatch(10, 24);

    expect(summary).toMatchObject({
      checked: 4, priceChanged: 1, delisted: 1, failed: 2, stoppedEarly: false,
    });
    expect(apartments.recordObservation).toHaveBeenCalledTimes(1);
    expect(apartments.recordObservation.mock.calls[0][0].url).toBe(apt(1).url);
    expect(apartments.markDelisted).toHaveBeenCalledWith("id2");
    expect(apartments.markCheckFailed.mock.calls.map((c) => c[0])).toEqual(["id3", "id4"]);
  });

  it("stops after three unreadable pages in a row", async () => {
    const failed = { outcome: "failed", reason: "HTTP 403" };
    const { scraper, apartments, service } = setup(
      [apt(1), apt(2), apt(3), apt(4), apt(5)],
      [failed, failed, failed, failed, failed]
    );
    const summary = await service.refreshBatch(10, 24);

    expect(summary).toMatchObject({ checked: 3, failed: 3, stoppedEarly: true });
    expect(scraper.checkListing).toHaveBeenCalledTimes(3);
    expect(apartments.markDelisted).not.toHaveBeenCalled();
  });
});
