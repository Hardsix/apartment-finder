import { launchPuppeteer } from "apify";
import * as _ from "lodash";

const stealthFetchSleepBaselineMs = 3000;

const sleep = (ms) => {
  return new Promise((resolve, reject) => {
    setTimeout(resolve, ms);
  });
};

let browser;
async function getBrowser() {
  if (browser) {
    return browser;
  }

  browser = await launchPuppeteer({
    stealth: true,
  });

  return browser;
}

async function fetchPageInStealth(
  url: string
): Promise<{ status?: number; content: string }> {
  await sleep(_.floor((1 + Math.random()) * stealthFetchSleepBaselineMs));

  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    const response = await page.goto(url);
    const content = await page.content();
    return { status: response ? response.status() : undefined, content };
  } finally {
    await page.close();
  }
}

async function fetchUrlInStealth(url: string): Promise<string> {
  return (await fetchPageInStealth(url)).content;
}

export { fetchUrlInStealth, fetchPageInStealth };
