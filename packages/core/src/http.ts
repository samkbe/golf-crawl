import { ScrapeError } from "./errors";
import type { Vendor } from "./types";

/** I/O dependencies handed to adapters, so tests can replace them. */
export interface ScrapeContext {
	fetch: typeof globalThis.fetch;
	signal?: AbortSignal;
	/** Where browser vendors (EzLinks, ChronoGolf, Golf ATX) send their requests. Unused by HTTP vendors. */
	browserService?: BrowserServiceConfig;
}

export interface BrowserServiceConfig {
	url: string;
	apiKey: string;
}

export const DEFAULT_USER_AGENT =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const BLOCKED_STATUSES = new Set([401, 403, 429, 503]);
const HTML_MARKER = /^\s*<(!doctype|html)/i;

/**
 * Performs a request and returns the parsed JSON body, classifying every failure
 * as a ScrapeError so the runner can decide whether to retry.
 */
export async function fetchJson(
	ctx: ScrapeContext,
	vendor: Vendor,
	url: string,
	init: RequestInit = {}
): Promise<unknown> {
	let res: Response;
	try {
		res = await ctx.fetch(url, {
			...init,
			headers: { "user-agent": DEFAULT_USER_AGENT, accept: "application/json", ...init.headers },
			signal: ctx.signal,
		});
	} catch (error) {
		if (isAbort(error)) {
			throw new ScrapeError("timeout", vendor, "Request timed out", { cause: error });
		}
		throw new ScrapeError("http", vendor, "Network request failed", { cause: error });
	}

	const body = await res.text();

	if (!res.ok) {
		const kind = BLOCKED_STATUSES.has(res.status) ? "blocked" : "http";
		throw new ScrapeError(kind, vendor, `Request returned ${res.status}`, {
			status: res.status,
			cause: body.slice(0, 500),
		});
	}

	if (body.trim() === "" || HTML_MARKER.test(body)) {
		throw new ScrapeError("blocked", vendor, "Expected JSON, got an empty or HTML response", {
			status: res.status,
			cause: body.slice(0, 500),
		});
	}

	try {
		return JSON.parse(body);
	} catch (error) {
		throw new ScrapeError("schema", vendor, "Response is not valid JSON", { status: res.status, cause: error });
	}
}

export function isAbort(error: unknown): boolean {
	return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}
