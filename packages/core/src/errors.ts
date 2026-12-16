import type { Vendor } from "./types";

/**
 * - blocked: bot protection, rate limiting, or an empty/HTML response. Retryable.
 * - http:    any other non-2xx response or network failure. Retryable.
 * - timeout: the request exceeded its deadline. Retryable.
 * - schema:  valid response in an unexpected shape. Not retryable: the parser needs updating.
 * - config:  the target's stored config is invalid. Not retryable: the row needs fixing.
 */
export type ScrapeErrorKind = "blocked" | "http" | "timeout" | "schema" | "config";

const RETRYABLE: ReadonlySet<ScrapeErrorKind> = new Set(["blocked", "http", "timeout"]);

export class ScrapeError extends Error {
	readonly kind: ScrapeErrorKind;
	readonly vendor: Vendor;
	readonly status?: number;

	constructor(
		kind: ScrapeErrorKind,
		vendor: Vendor,
		message: string,
		options: { status?: number; cause?: unknown } = {}
	) {
		super(message, { cause: options.cause });
		this.name = "ScrapeError";
		this.kind = kind;
		this.vendor = vendor;
		this.status = options.status;
	}

	get retryable(): boolean {
		return RETRYABLE.has(this.kind);
	}
}
