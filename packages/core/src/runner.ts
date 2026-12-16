import { ScrapeError } from "./errors";
import type { BrowserServiceConfig, ScrapeContext } from "./http";
import { localToday } from "./schedule";
import type { ParsedTeeTime } from "./types";
import type { VendorAdapter } from "./vendors/adapter";

export interface RunOptions {
	/** Per-attempt deadline. */
	timeoutMs?: number;
	maxAttempts?: number;
	/** Delay before the second attempt; doubles each retry. */
	baseBackoffMs?: number;
	fetch?: typeof globalThis.fetch;
	browserService?: BrowserServiceConfig;
	sleep?: (ms: number) => Promise<void>;
}

export interface RunInput {
	/** The fetch target's stored config, validated here. */
	config: unknown;
	date: string;
	timezone: string;
}

export interface RunResult {
	/** Only tee times on the requested local date. */
	teeTimes: ParsedTeeTime[];
	/** Tee times the vendor returned for another local date, dropped. */
	offDate: number;
	attempts: number;
	durationMs: number;
}

const DEFAULTS = { timeoutMs: 20_000, maxAttempts: 3, baseBackoffMs: 1_000 };

/**
 * Scrapes one target for one date: validates config, then fetch + parse with a
 * timeout, retrying only retryable failures. Throws a ScrapeError on final failure,
 * with the attempt count attached as `attempts`.
 */
export async function runScrape<C>(
	adapter: VendorAdapter<C>,
	input: RunInput,
	options: RunOptions = {}
): Promise<RunResult> {
	const { timeoutMs, maxAttempts, baseBackoffMs } = { ...DEFAULTS, ...options };
	const fetchImpl = options.fetch ?? globalThis.fetch;
	const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
	const started = Date.now();

	const parsedConfig = adapter.configSchema.safeParse(input.config);
	if (!parsedConfig.success) {
		throw Object.assign(
			new ScrapeError("config", adapter.vendor, "Invalid fetch target config", { cause: parsedConfig.error }),
			{ attempts: 0 }
		);
	}
	const request = { config: parsedConfig.data, date: input.date, timezone: input.timezone };

	for (let attempt = 1; ; attempt++) {
		const ctx: ScrapeContext = {
			fetch: fetchImpl,
			signal: AbortSignal.timeout(timeoutMs),
			browserService: options.browserService,
		};
		try {
			const raw = await adapter.fetch(ctx, request);
			const parsed = adapter.parse(raw, request);
			// Vendors sometimes include other days: GolfBack's response for tomorrow carries
			// tonight's last open slots. Those belong to the other date's snapshot.
			const teeTimes = parsed.filter((t) => localToday(input.timezone, t.startsAt) === input.date);
			return {
				teeTimes,
				offDate: parsed.length - teeTimes.length,
				attempts: attempt,
				durationMs: Date.now() - started,
			};
		} catch (error) {
			const scrapeError =
				error instanceof ScrapeError
					? error
					: new ScrapeError("schema", adapter.vendor, "Unexpected error while parsing", { cause: error });

			if (!scrapeError.retryable || attempt >= maxAttempts) {
				throw Object.assign(scrapeError, { attempts: attempt });
			}
			await sleep(baseBackoffMs * 2 ** (attempt - 1));
		}
	}
}
