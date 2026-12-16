import type { z } from "zod";
import type { ScrapeContext } from "../http";
import type { ParsedTeeTime, Vendor } from "../types";

/** What a single scrape is about: one fetch target, one local date. */
export interface ScrapeRequest<C> {
	config: C;
	/** Local calendar date at the course, YYYY-MM-DD. */
	date: string;
	/** IANA timezone of the course, e.g. America/Chicago. */
	timezone: string;
}

export interface VendorAdapter<C> {
	vendor: Vendor;
	/** Validates a fetch target's stored config. */
	configSchema: z.ZodType<C>;
	/** I/O only: returns the vendor's raw response. */
	fetch(ctx: ScrapeContext, request: ScrapeRequest<C>): Promise<unknown>;
	/** Pure: turns a raw response into tee times. Throws ScrapeError("schema") on unexpected shapes. */
	parse(raw: unknown, request: ScrapeRequest<C>): ParsedTeeTime[];
}

/** Helper so each adapter infers its config type from its schema. */
export function defineAdapter<C>(adapter: VendorAdapter<C>): VendorAdapter<C> {
	return adapter;
}
