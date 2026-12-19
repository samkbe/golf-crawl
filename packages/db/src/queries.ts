import { dayDiff, isQuietHours, localToday, refreshIntervalMs, type Vendor } from "@golf-crawl/core";
import { and, asc, eq, gt, inArray, isNotNull, max } from "drizzle-orm";
import type { AnyDb } from "./snapshot";
import { courses, fetchTargets, scrapeRuns, teeTimes } from "./schema";

export async function listActiveTargets(db: AnyDb) {
	return db
		.select({
			id: fetchTargets.id,
			vendor: fetchTargets.vendor,
			config: fetchTargets.config,
			timezone: fetchTargets.timezone,
			refreshProfile: fetchTargets.refreshProfile,
		})
		.from(fetchTargets)
		.where(eq(fetchTargets.status, "active"));
}

export type ActiveTarget = Awaited<ReturnType<typeof listActiveTargets>>[number];

export async function getTarget(db: AnyDb, id: string) {
	const [row] = await db.select().from(fetchTargets).where(eq(fetchTargets.id, id));
	return row;
}

/** Latest attempt (any status) per target and local date since `since`. Key: `${targetId}|${localDate}`. */
export async function lastAttempts(db: AnyDb, since: Date): Promise<Map<string, Date>> {
	const rows = await db
		.select({ targetId: scrapeRuns.targetId, localDate: scrapeRuns.localDate, at: max(scrapeRuns.startedAt) })
		.from(scrapeRuns)
		.where(gt(scrapeRuns.startedAt, since))
		.groupBy(scrapeRuns.targetId, scrapeRuns.localDate);
	return new Map(rows.filter((r) => r.at).map((r) => [`${r.targetId}|${r.localDate}`, r.at!]));
}

/** Targets with a blocked run since `since`. */
export async function recentlyBlocked(db: AnyDb, since: Date): Promise<Set<string>> {
	const rows = await db
		.selectDistinct({ targetId: scrapeRuns.targetId })
		.from(scrapeRuns)
		.where(and(eq(scrapeRuns.status, "blocked"), gt(scrapeRuns.startedAt, since)));
	return new Set(rows.map((r) => r.targetId));
}

export type CourseSnapshot = {
	slug: string;
	name: string;
	timezone: string;
	refreshProfile: "standard" | "expensive";
	vendor: Vendor;
	/** Whether the worker is scraping this course. */
	active: boolean;
	/** When this course's data for the date was last refreshed successfully; null if never. */
	refreshedAt: Date | null;
	teeTimes: {
		startsAt: Date;
		holes: number | null;
		minPlayers: number;
		maxPlayers: number;
		priceCents: number | null;
		bookingUrl: string | null;
	}[];
};

/** A course as the site lists it. */
export type ListedCourse = {
	slug: string;
	name: string;
	city: string | null;
	state: string | null;
	lat: number;
	lng: number;
};

/**
 * The site's course list: active courses that have coordinates (the map needs them),
 * sorted by name. Pending courses stay hidden until onboarding marks them active.
 */
export async function listCourses(db: AnyDb): Promise<ListedCourse[]> {
	const rows = await db
		.select({ slug: courses.slug, name: courses.name, city: courses.city, state: courses.state, lat: courses.lat, lng: courses.lng })
		.from(courses)
		.where(and(eq(courses.status, "active"), isNotNull(courses.lat), isNotNull(courses.lng)))
		.orderBy(asc(courses.name));
	return rows.map((r) => ({ ...r, lat: r.lat!, lng: r.lng! }));
}

/** The read path: stored tee times for the given course slugs on one local date. Unknown slugs are omitted. */
export async function getTeeTimes(db: AnyDb, localDate: string, slugs: string[]): Promise<CourseSnapshot[]> {
	if (slugs.length === 0) return [];
	const courseRows = await db
		.select({
			id: courses.id,
			slug: courses.slug,
			name: courses.name,
			targetId: courses.targetId,
			bookingUrl: courses.bookingUrl,
			timezone: fetchTargets.timezone,
			refreshProfile: fetchTargets.refreshProfile,
			vendor: fetchTargets.vendor,
			status: fetchTargets.status,
		})
		.from(courses)
		.innerJoin(fetchTargets, eq(fetchTargets.id, courses.targetId))
		.where(inArray(courses.slug, slugs));
	if (courseRows.length === 0) return [];

	const [okRuns, rows] = await Promise.all([
		db
			.select({ targetId: scrapeRuns.targetId, at: max(scrapeRuns.startedAt) })
			.from(scrapeRuns)
			.where(
				and(
					inArray(scrapeRuns.targetId, [...new Set(courseRows.map((c) => c.targetId))]),
					eq(scrapeRuns.localDate, localDate),
					eq(scrapeRuns.status, "ok")
				)
			)
			.groupBy(scrapeRuns.targetId),
		db
			.select()
			.from(teeTimes)
			.where(
				and(
					eq(teeTimes.localDate, localDate),
					inArray(
						teeTimes.courseId,
						courseRows.map((c) => c.id)
					)
				)
			)
			.orderBy(asc(teeTimes.startsAt)),
	]);
	const refreshedAt = new Map(okRuns.map((r) => [r.targetId, r.at]));

	return courseRows.map((c) => ({
		slug: c.slug,
		name: c.name,
		timezone: c.timezone,
		refreshProfile: c.refreshProfile,
		vendor: c.vendor,
		active: c.status === "active",
		refreshedAt: refreshedAt.get(c.targetId) ?? null,
		teeTimes: rows
			.filter((r) => r.courseId === c.id)
			.map((r) => ({
				startsAt: r.startsAt,
				holes: r.holes,
				minPlayers: r.minPlayers,
				maxPlayers: r.maxPlayers,
				priceCents: r.priceCents,
				bookingUrl: r.bookingUrl ?? c.bookingUrl,
			})),
	}));
}

/** Stored data older than this many refresh intervals is treated as missing (the worker is probably down). */
export const STALE_AFTER_INTERVALS = 3;

/**
 * Whether the app should serve this snapshot instead of scraping live. False when the course
 * has never been scraped (e.g. its target is paused), when the date is outside the 14-day
 * horizon, or when the data is too old.
 */
export function isSnapshotFresh(snapshot: CourseSnapshot, localDate: string, now: Date = new Date()): boolean {
	const { refreshedAt, refreshProfile, timezone } = snapshot;
	if (!refreshedAt) return false;
	const dayOffset = dayDiff(localToday(timezone, now), localDate);
	// The longer of the interval now and when it was scraped: data from 5:30am stays fresh
	// at 6am, when the interval drops back from quiet hours, until the worker catches up.
	const intervals = [now, refreshedAt].map((at) =>
		refreshIntervalMs(refreshProfile, dayOffset, { quiet: isQuietHours(timezone, at) }),
	);
	if (intervals[0] === undefined) return false;
	const interval = Math.max(...intervals.map((ms) => ms ?? 0));
	return now.getTime() - refreshedAt.getTime() <= STALE_AFTER_INTERVALS * interval;
}
