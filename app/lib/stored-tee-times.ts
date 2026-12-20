import "server-only";
import { getTeeTimes, isSnapshotFresh, type CourseSnapshot } from "@golf-crawl/db";
import type { TeeTime } from "@/app/types";
import { captureError } from "@/app/lib/logger";
import { getDb } from "@/app/lib/db";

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

/**
 * `hasLiveScraper`: courses the app can't scrape live (every course added by onboarding) are
 * worker-only too, so a stale snapshot is served rather than nothing.
 */
export function selectStored(
	snapshots: CourseSnapshot[],
	localDate: string,
	now: Date = new Date(),
	hasLiveScraper: (slug: string) => boolean = () => true
): StoredTeeTimes {
	const stored: StoredTeeTimes = { teeTimes: new Map(), unavailable: new Set() };
	for (const s of snapshots) {
		const workerOnly = s.active && (WORKER_ONLY.has(s.vendor) || !hasLiveScraper(s.slug));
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
export async function getStoredTeeTimes(
	localDate: string,
	courseKeys: string[],
	hasLiveScraper?: (slug: string) => boolean
): Promise<StoredTeeTimes> {
	if (!process.env.DATABASE_URL) return selectStored([], localDate);
	try {
		return selectStored(await getTeeTimes(getDb(), localDate, courseKeys), localDate, new Date(), hasLiveScraper);
	} catch (error) {
		captureError(error, { scrapeDate: localDate, source: "postgres" }, "warning");
		return selectStored([], localDate);
	}
}
