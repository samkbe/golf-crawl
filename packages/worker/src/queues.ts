import type { RunOptions, SupportedVendor } from "@golf-crawl/core";

type QueueSettings = {
	/** Worker slots for this vendor. */
	concurrency: number;
	/** Pause after each job, per slot. */
	gapMs: number;
	/**
	 * Send this vendor's requests through the Decodo proxy. For vendors whose Cloudflare
	 * blocks datacenter IPs (Railway's included); the others go direct.
	 */
	proxy?: boolean;
	/** After a blocked scrape, leave the vendor alone for this long. Queued jobs are skipped, not run. */
	blockCooldownMs?: number;
	/** Passed to runScrape. */
	run?: Pick<RunOptions, "timeoutMs" | "maxAttempts">;
};

/**
 * Per-vendor rate limit. A vendor sees at most about
 * concurrency * (1000 / (requestMs + gapMs)) requests per second from us.
 */
export const VENDOR_QUEUES: Record<SupportedVendor, QueueSettings> = {
	foreup: { concurrency: 2, gapMs: 1_000 },
	teeitup: { concurrency: 2, gapMs: 1_000, proxy: true }, // 403 from Railway's IPs.
	golfback: { concurrency: 2, gapMs: 1_000 },
	// The browser service runs one scrape at a time per vendor and already retries
	// (fresh browser, new proxy IP) up to 4 times, so we make one long attempt.
	ezlinks: { concurrency: 1, gapMs: 2_000, run: { timeoutMs: 240_000, maxAttempts: 1 } },
	chronogolf: { concurrency: 1, gapMs: 2_000, run: { timeoutMs: 240_000, maxAttempts: 1 } },
	// About 45 s per date. The timeout stays under the job's 120 s expiry.
	golfatx: { concurrency: 1, gapMs: 5_000, blockCooldownMs: 15 * 60_000, run: { timeoutMs: 110_000, maxAttempts: 1 } },
};

export const PLAN_QUEUE = "plan";

export function scrapeQueue(vendor: string) {
	return `scrape-${vendor}`;
}
