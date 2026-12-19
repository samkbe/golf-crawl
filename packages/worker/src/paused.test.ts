import { courses, fetchTargets, getTeeTimes, isSnapshotFresh, listActiveTargets, seed } from "@golf-crawl/db";
import { createTestDb } from "@golf-crawl/db/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleScrapeJob } from "./handler";
import { planDue } from "./plan";

/** Courses that stay on the old on-demand path: paused in the database, scraped live by the app. */
const GOLF_ATX = ["lions", "jimmyClay", "royKizer", "morrisWilliams"];
// Club Prophet (Double J Ranch, Plum Creek) and GolfWithAccess (Kissing Tree) have no worker adapter yet.
const NO_ADAPTER = ["doubleJRanch", "plumCreek", "kissingTree"];
const ON_DEMAND = ["starRanch", "greyRock", "lostPines", "forestCreek", ...GOLF_ATX, ...NO_ADAPTER];

describe("paused (on-demand) courses", () => {
	let t: Awaited<ReturnType<typeof createTestDb>>;
	beforeAll(async () => {
		t = await createTestDb();
	});
	afterAll(() => t.close());

	it("seeds EzLinks, ChronoGolf, Golf ATX and adapter-less vendors as paused, everything else active", async () => {
		const rows = await t.db
			.select({ slug: courses.slug, vendor: fetchTargets.vendor, status: fetchTargets.status })
			.from(courses)
			.innerJoin(fetchTargets, eq(fetchTargets.id, courses.targetId));
		for (const row of rows) {
			expect(row.status, row.slug).toBe(ON_DEMAND.includes(row.slug) ? "paused" : "active");
		}
		const active = new Set(rows.filter((r) => r.status === "active").map((r) => r.vendor));
		expect(active).toEqual(new Set(["foreup", "teeitup", "golfback"]));
	});

	it("are never scheduled by the planner", async () => {
		const targets = await listActiveTargets(t.db);
		const due = planDue(targets, new Map());
		expect(new Set(due.map((d) => d.vendor))).toEqual(new Set(["foreup", "teeitup", "golfback"]));
		expect(due).toHaveLength(8 * 14);
	});

	it("are skipped if a job for one is somehow queued", async () => {
		const [row] = await t.db.select({ id: courses.targetId }).from(courses).where(eq(courses.slug, "starRanch"));
		expect(await handleScrapeJob(t.db, { targetId: row!.id, localDate: "2026-12-14" })).toEqual({
			status: "skipped",
			reason: "target is paused",
		});
	});

	it("are never served from the database, so the app scrapes them live", async () => {
		const snapshots = await getTeeTimes(t.db, "2026-12-14", ON_DEMAND);
		expect(snapshots).toHaveLength(ON_DEMAND.length);
		for (const s of snapshots) expect(isSnapshotFresh(s, "2026-12-14"), s.slug).toBe(false);
	});

	it("stay as they are when the seed runs again", async () => {
		const [row] = await t.db.select({ id: courses.targetId }).from(courses).where(eq(courses.slug, "forestCreek"));
		await t.db.update(fetchTargets).set({ status: "active" }).where(eq(fetchTargets.id, row!.id));
		await seed(t.db);
		const [after] = await t.db.select({ status: fetchTargets.status }).from(fetchTargets).where(eq(fetchTargets.id, row!.id));
		expect(after?.status).toBe("active"); // Re-seeding doesn't undo a manual change.
	});
});

describe("isSnapshotFresh", () => {
	const now = new Date("2026-12-11T18:00:00Z"); // Noon in Austin, Dec 11.
	const snapshot = (minutesAgo: number | null) => ({
		slug: "riverside",
		name: "Riverside",
		timezone: "America/Chicago",
		refreshProfile: "standard" as const,
		vendor: "foreup" as const,
		active: true,
		refreshedAt: minutesAgo === null ? null : new Date(now.getTime() - minutesAgo * 60_000),
		teeTimes: [],
	});

	it("serves data within 3 refresh intervals", () => {
		expect(isSnapshotFresh(snapshot(10), "2026-12-11", now)).toBe(true); // today: 15 min tier
		expect(isSnapshotFresh(snapshot(45), "2026-12-11", now)).toBe(true);
		expect(isSnapshotFresh(snapshot(170), "2026-12-14", now)).toBe(true); // day 3: 2 h tier
	});

	it("falls back to live scraping when data is stale, missing or outside the horizon", () => {
		expect(isSnapshotFresh(snapshot(46), "2026-12-11", now)).toBe(false);
		expect(isSnapshotFresh(snapshot(null), "2026-12-11", now)).toBe(false);
		expect(isSnapshotFresh(snapshot(1), "2026-12-10", now)).toBe(false); // yesterday
		expect(isSnapshotFresh(snapshot(1), "2026-12-25", now)).toBe(false); // 14 days out
	});

	it("allows longer gaps overnight and across the 6am switch", () => {
		const at = (iso: string, minutesAgo: number) => ({
			...snapshot(0),
			refreshedAt: new Date(new Date(iso).getTime() - minutesAgo * 60_000),
		});
		const isFresh = (iso: string, minutesAgo: number) => isSnapshotFresh(at(iso, minutesAgo), "2026-12-11", new Date(iso));
		expect(isFresh("2026-12-11T09:00:00Z", 170)).toBe(true); // 3am: 1 h quiet interval
		expect(isFresh("2026-12-11T09:00:00Z", 181)).toBe(false);
		expect(isFresh("2026-12-11T12:05:00Z", 60)).toBe(true); // 6:05am, scraped at 5:05am
		expect(isFresh("2026-12-11T15:00:00Z", 60)).toBe(false); // 9am, scraped at 8am
	});
});
