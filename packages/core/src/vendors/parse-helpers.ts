import type { z } from "zod";
import { fromZonedTime } from "date-fns-tz";
import { ScrapeError } from "../errors";
import type { Vendor } from "../types";

export function parseWith<T>(schema: z.ZodType<T>, raw: unknown, vendor: Vendor): T {
	const result = schema.safeParse(raw);
	if (!result.success) {
		throw new ScrapeError("schema", vendor, "Response shape changed", { cause: result.error });
	}
	return result.data;
}

/** "2026-12-13 07:00" or "2026-12-13T07:00:00" in the course's timezone → UTC Date. */
export function localToUtc(localDateTime: string, timezone: string): Date {
	return fromZonedTime(localDateTime.replace(" ", "T"), timezone);
}

export function dollarsToCents(dollars: number | null | undefined): number | null {
	return dollars == null ? null : Math.round(dollars * 100);
}

export function toHoles(value: unknown): 9 | 18 | null {
	const n = Number(value);
	return n === 9 || n === 18 ? n : null;
}

/** YYYY-MM-DD → MM-DD-YYYY */
export function toMmDdYyyy(date: string): string {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
	if (!m) throw new Error(`Expected YYYY-MM-DD, got "${date}"`);
	return `${m[2]}-${m[3]}-${m[1]}`;
}
