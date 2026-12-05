import PQueue from "p-queue";

/** One queue for everything that talks to the sites, so runs never overlap. */
export const jobQueue = new PQueue({ concurrency: 1 });
