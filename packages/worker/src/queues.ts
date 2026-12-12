import type { SupportedVendor } from "@golf-crawl/core";

/**
 * Per-vendor rate limit. Each vendor gets `concurrency` worker slots, and each slot waits
 * `gapMs` after a job before taking the next, so a vendor sees at most about
 * concurrency * (1000 / (requestMs + gapMs)) requests per second from us.
 */
export const VENDOR_QUEUES: Record<SupportedVendor, { concurrency: number; gapMs: number }> = {
	foreup: { concurrency: 2, gapMs: 1_000 },
	teeitup: { concurrency: 2, gapMs: 1_000 },
	golfback: { concurrency: 2, gapMs: 1_000 },
};

export const PLAN_QUEUE = "plan";

export function scrapeQueue(vendor: string) {
	return `scrape-${vendor}`;
}
