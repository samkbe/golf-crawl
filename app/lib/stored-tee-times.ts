import "server-only";
import { dayDiff, localToday, refreshIntervalMs } from "@golf-crawl/core";
import { createDb, getTeeTimes, type CourseSnapshot } from "@golf-crawl/db";
import type { TeeTime } from "@/app/types";
import { captureError } from "@/app/lib/logger";

/** Stored data older than this many refresh intervals is treated as missing (the worker is probably down). */
const STALE_AFTER_INTERVALS = 3;

let db: ReturnType<typeof createDb>["db"] | undefined;
function getDb() {
	// One small pool per function instance. Use Neon's pooled connection string in Vercel.
	db ??= createDb(process.env.DATABASE_URL, { max: 3 }).db;
	return db;
}

export function isFresh(snapshot: CourseSnapshot, localDate: string, now = new Date()): boolean {
	if (!snapshot.refreshedAt) return false;
	const interval = refreshIntervalMs(snapshot.refreshProfile, dayDiff(localToday(snapshot.timezone, now), localDate));
	if (interval === undefined) return false; // Past date or beyond the horizon: the worker doesn't keep it fresh.
	return now.getTime() - snapshot.refreshedAt.getTime() <= STALE_AFTER_INTERVALS * interval;
}

export function toTeeTimes(snapshot: CourseSnapshot): TeeTime[] {
	return snapshot.teeTimes.map((t) => ({
		date: t.startsAt,
		courseName: snapshot.name,
		openSlots: String(t.maxPlayers),
		price: t.priceCents === null ? undefined : t.priceCents / 100,
		bookingLink: t.bookingUrl ?? undefined,
	}));
}

/**
 * Tee times the worker has already stored, keyed by course key, for courses whose data is fresh.
 * Courses missing from the result (not in the database yet, stale, or any database error) should
 * be scraped live as before, so this is safe to enable before the worker is running.
 */
export async function getStoredTeeTimes(localDate: string, courseKeys: string[]): Promise<Map<string, TeeTime[]>> {
	if (!process.env.DATABASE_URL) return new Map();
	try {
		const snapshots = await getTeeTimes(getDb(), localDate, courseKeys);
		return new Map(snapshots.filter((s) => isFresh(s, localDate)).map((s) => [s.slug, toTeeTimes(s)]));
	} catch (error) {
		captureError(error, { scrapeDate: localDate, source: "postgres" }, "warning");
		return new Map();
	}
}
