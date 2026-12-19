import "server-only";
import { createDb, getTeeTimes, isSnapshotFresh, type CourseSnapshot } from "@golf-crawl/db";
import type { TeeTime } from "@/app/types";
import { captureError } from "@/app/lib/logger";

let db: ReturnType<typeof createDb>["db"] | undefined;
function getDb() {
	// One small pool per function instance. Use Neon's pooled connection string in Vercel.
	db ??= createDb(process.env.DATABASE_URL, { max: 3 }).db;
	return db;
}

export function toTeeTimes(snapshot: CourseSnapshot): TeeTime[] {
	return snapshot.teeTimes.map((t) => ({
		date: t.startsAt,
		courseName: snapshot.name,
		openSlots: String(t.maxPlayers),
		price: t.priceCents === null ? undefined : t.priceCents / 100,
		bookingLink: t.bookingUrl ?? undefined,
		asOf: snapshot.refreshedAt ?? undefined,
	}));
}

export type StoredTeeTimes = {
	/** Courses to serve from the database. */
	teeTimes: Map<string, TeeTime[]>;
	/** Courses with nothing to serve that must not be scraped live either. */
	unavailable: Set<string>;
};

/**
 * Vendors the app never scrapes live once the worker has them. Golf ATX blocks Vercel's IPs, so
 * old data beats a live attempt; the worker keeps the last good snapshot when a scrape fails.
 */
const WORKER_ONLY = new Set<CourseSnapshot["vendor"]>(["golfatx"]);

export function selectStored(snapshots: CourseSnapshot[], localDate: string, now: Date = new Date()): StoredTeeTimes {
	const stored: StoredTeeTimes = { teeTimes: new Map(), unavailable: new Set() };
	for (const s of snapshots) {
		const workerOnly = s.active && WORKER_ONLY.has(s.vendor);
		if (isSnapshotFresh(s, localDate, now) || (workerOnly && s.refreshedAt)) stored.teeTimes.set(s.slug, toTeeTimes(s));
		else if (workerOnly) stored.unavailable.add(s.slug);
	}
	return stored;
}

/**
 * What the worker has stored for these courses. Courses in neither result (not in the database,
 * paused, stale, or any database error) are scraped live as before, so this is safe to enable
 * before the worker is running.
 */
export async function getStoredTeeTimes(localDate: string, courseKeys: string[]): Promise<StoredTeeTimes> {
	if (!process.env.DATABASE_URL) return selectStored([], localDate);
	try {
		return selectStored(await getTeeTimes(getDb(), localDate, courseKeys), localDate);
	} catch (error) {
		captureError(error, { scrapeDate: localDate, source: "postgres" }, "warning");
		return selectStored([], localDate);
	}
}
