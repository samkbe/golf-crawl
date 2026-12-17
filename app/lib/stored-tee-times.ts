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

/**
 * Tee times the worker has already stored, keyed by course key, for courses whose data is fresh.
 * Courses missing from the result (not in the database, paused, stale, or any database error)
 * are scraped live as before, so this is safe to enable before the worker is running.
 */
export async function getStoredTeeTimes(localDate: string, courseKeys: string[]): Promise<Map<string, TeeTime[]>> {
	if (!process.env.DATABASE_URL) return new Map();
	try {
		const snapshots = await getTeeTimes(getDb(), localDate, courseKeys);
		return new Map(snapshots.filter((s) => isSnapshotFresh(s, localDate)).map((s) => [s.slug, toTeeTimes(s)]));
	} catch (error) {
		captureError(error, { scrapeDate: localDate, source: "postgres" }, "warning");
		return new Map();
	}
}
