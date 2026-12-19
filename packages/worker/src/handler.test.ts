import { foreup, localToday, teeitup } from "@golf-crawl/core";
import { courses, fetchTargets, getTeeTimes, lastAttempts, scrapeRuns } from "@golf-crawl/db";
import { createTestDb } from "@golf-crawl/db/testing";
import { desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import riversideFixture from "../../core/src/vendors/__fixtures__/foreup-riverside.json";
import harveyFixture from "../../core/src/vendors/__fixtures__/teeitup-harvey.json";
import { handleScrapeJob } from "./handler";

const DATE = "2026-12-13";
const TZ = "America/Chicago";
const noSleep = async () => {};

function jsonFetch(body: unknown, status = 200) {
	return vi.fn<typeof globalThis.fetch>(async () => new Response(JSON.stringify(body), { status }));
}

describe("handleScrapeJob (PGlite)", () => {
	let t: Awaited<ReturnType<typeof createTestDb>>;
	const targetIdFor = async (slug: string) => {
		const [row] = await t.db.select({ id: courses.targetId }).from(courses).where(eq(courses.slug, slug));
		return row!.id;
	};

	beforeAll(async () => {
		t = await createTestDb();
	});
	afterAll(() => t.close());

	it("stores a successful scrape and serves it on the read path", async () => {
		const targetId = await targetIdFor("riverside");
		const outcome = await handleScrapeJob(t.db, { targetId, localDate: DATE }, { fetch: jsonFetch(riversideFixture) });

		const expected = foreup.parse(riversideFixture, {
			config: { facilityId: "21469", scheduleId: "7880" },
			date: DATE,
			timezone: TZ,
		});
		expect(outcome).toMatchObject({ status: "ok", count: expected.length, unmatched: 0, attempts: 1 });

		const [snapshot] = await getTeeTimes(t.db, DATE, ["riverside"]);
		expect(snapshot?.name).toBe("Riverside");
		expect(snapshot?.refreshedAt).toBeInstanceOf(Date);
		expect(snapshot?.teeTimes).toHaveLength(expected.length);
		expect(snapshot?.teeTimes[0]).toEqual({
			startsAt: expected[0]!.startsAt,
			holes: expected[0]!.holes,
			minPlayers: expected[0]!.minPlayers,
			maxPlayers: expected[0]!.maxPlayers,
			priceCents: expected[0]!.priceCents,
			bookingUrl: expected[0]!.bookingUrl,
		});

		const [target] = await t.db.select().from(fetchTargets).where(eq(fetchTargets.id, targetId));
		expect(target?.lastSuccessAt).toBeInstanceOf(Date);
		expect(target?.consecutiveFailures).toBe(0);
	});

	it("replaces the previous snapshot instead of appending to it", async () => {
		const targetId = await targetIdFor("riverside");
		const oneSlot = [riversideFixture[0]];
		await handleScrapeJob(t.db, { targetId, localDate: DATE }, { fetch: jsonFetch(oneSlot) });
		const [snapshot] = await getTeeTimes(t.db, DATE, ["riverside"]);
		expect(snapshot?.teeTimes).toHaveLength(1);
	});

	it("keeps the last good data when a scrape fails, and records why", async () => {
		const targetId = await targetIdFor("riverside");
		const outcome = await handleScrapeJob(
			t.db,
			{ targetId, localDate: DATE },
			{ fetch: jsonFetch({ error: "slow down" }, 429), sleep: noSleep }
		);
		expect(outcome).toMatchObject({ status: "blocked", attempts: 3 });

		const [snapshot] = await getTeeTimes(t.db, DATE, ["riverside"]);
		expect(snapshot?.teeTimes).toHaveLength(1);

		const [run] = await t.db
			.select()
			.from(scrapeRuns)
			.where(eq(scrapeRuns.targetId, targetId))
			.orderBy(desc(scrapeRuns.startedAt))
			.limit(1);
		expect(run).toMatchObject({ status: "blocked", attempts: 3, localDate: DATE });
		expect(run?.errorMessage).toContain("429");

		const [target] = await t.db.select().from(fetchTargets).where(eq(fetchTargets.id, targetId));
		expect(target?.consecutiveFailures).toBe(1);
	});

	it("records schema errors without retrying", async () => {
		const targetId = await targetIdFor("colovista");
		const fetch = jsonFetch({ unexpected: true });
		const outcome = await handleScrapeJob(t.db, { targetId, localDate: DATE }, { fetch, sleep: noSleep });
		expect(outcome).toMatchObject({ status: "schema", attempts: 1 });
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it("stores 9 and 18 hole options at the same time as separate rows", async () => {
		const targetId = await targetIdFor("harveyPenick");
		await handleScrapeJob(t.db, { targetId, localDate: DATE }, { fetch: jsonFetch(harveyFixture) });
		const expected = teeitup.parse(harveyFixture, {
			config: { alias: "harvey-penick-golf-campus", facilityId: "1020", domain: "teeitup.golf" },
			date: DATE,
			timezone: TZ,
		});
		const [snapshot] = await getTeeTimes(t.db, DATE, ["harveyPenick"]);
		expect(snapshot?.teeTimes).toHaveLength(expected.length);
		const at2pm = snapshot?.teeTimes.filter((r) => r.startsAt.toISOString() === "2026-12-13T14:00:00.000Z");
		expect(at2pm?.map((r) => r.holes).sort()).toEqual([18, 9]);
	});

	it("skips a date that was queued again while its scrape was still running", async () => {
		const targetId = await targetIdFor("falconhead");
		const localDate = localToday(TZ);
		const fetch = jsonFetch({ error: "down" }, 500);
		const run = () => handleScrapeJob(t.db, { targetId, localDate }, { fetch, maxAttempts: 1, onlyIfDue: true });
		expect(await run()).toMatchObject({ status: "http" });
		expect(await run()).toEqual({ status: "skipped", reason: "not due" });
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it("skips paused and unknown targets without recording a run", async () => {
		const targetId = await targetIdFor("teravista");
		await t.db.update(fetchTargets).set({ status: "paused" }).where(eq(fetchTargets.id, targetId));
		const fetch = jsonFetch([]);
		expect(await handleScrapeJob(t.db, { targetId, localDate: DATE }, { fetch })).toEqual({
			status: "skipped",
			reason: "target is paused",
		});
		expect(
			await handleScrapeJob(t.db, { targetId: "00000000-0000-0000-0000-000000000000", localDate: DATE }, { fetch })
		).toMatchObject({ status: "skipped" });
		expect(fetch).not.toHaveBeenCalled();
	});

	it("reports the latest attempt per target and date for the planner", async () => {
		const attempts = await lastAttempts(t.db, new Date(Date.now() - 60_000));
		expect(attempts.get(`${await targetIdFor("riverside")}|${DATE}`)).toBeInstanceOf(Date);
		expect(attempts.has(`${await targetIdFor("teravista")}|${DATE}`)).toBe(false);
	});

	it("returns courses with no data yet as never refreshed", async () => {
		const [snapshot] = await getTeeTimes(t.db, DATE, ["averyRanch"]);
		expect(snapshot).toMatchObject({ slug: "averyRanch", refreshedAt: null, teeTimes: [] });
		expect(await getTeeTimes(t.db, DATE, ["notACourse"])).toEqual([]);
	});
});
