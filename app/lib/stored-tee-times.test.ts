import { courses, fetchTargets, getTeeTimes, listActiveTargets, recentlyBlocked } from "@golf-crawl/db";
import { createTestDb } from "@golf-crawl/db/testing";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { selectStored } from "./stored-tee-times";
import fixture from "../../packages/core/src/vendors/__fixtures__/golfatx-2026-12-18.json";
import { handleScrapeJob } from "../../packages/worker/src/handler";
import { withoutCoolingDown } from "../../packages/worker/src/plan";

vi.mock("@/app/lib/logger", () => ({ captureError: vi.fn() }));

const DATE = "2026-12-18";
const SLUGS = ["lions", "jimmyClay", "royKizer", "morrisWilliams"];
const COOLDOWN = 15 * 60_000;
const browserService = { url: "https://browser.example.test", apiKey: "k" };
const respond = (body: unknown, status = 200) =>
	vi.fn<typeof globalThis.fetch>(async () => new Response(JSON.stringify(body), { status }));

describe("Golf ATX through the worker (PGlite)", () => {
	let t: Awaited<ReturnType<typeof createTestDb>>;
	let targetId: string;
	const job = (fetch: typeof globalThis.fetch) =>
		handleScrapeJob(t.db, { targetId, localDate: DATE }, { fetch, browserService, maxAttempts: 1, blockCooldownMs: COOLDOWN });
	const stored = async (now?: Date) => selectStored(await getTeeTimes(t.db, DATE, SLUGS), DATE, now);

	beforeAll(async () => {
		t = await createTestDb();
		const [row] = await t.db.select({ id: courses.targetId }).from(courses).where(eq(courses.slug, "lions"));
		targetId = row!.id;
	});
	afterAll(() => t.close());

	it("leaves courses to live scraping while paused", async () => {
		const { teeTimes, unavailable } = await stored();
		expect(teeTimes.size + unavailable.size).toBe(0);
	});

	it("is never scraped live once active, even with no data yet", async () => {
		await t.db.update(fetchTargets).set({ status: "active" }).where(eq(fetchTargets.id, targetId));
		expect((await stored()).unavailable).toEqual(new Set(SLUGS));
	});

	it("stores each course's own tee times from one scrape", async () => {
		expect(await job(respond(fixture))).toMatchObject({ status: "ok", count: fixture.rows.length, unmatched: 0 });
		const { teeTimes } = await stored();
		expect(teeTimes.get("lions")).toHaveLength(fixture.rows.filter((r) => r.course.startsWith("Lions")).length);
		expect([...teeTimes.keys()].sort()).toEqual([...SLUGS].sort());
	});

	it("after a block, keeps serving the old data and skips jobs until the cooldown ends", async () => {
		const blocked = respond({ error: "Scrape failed", message: "Golf ATX blocked", kind: "blocked" }, 503);
		expect(await job(blocked)).toMatchObject({ status: "blocked", attempts: 1 });
		expect((await stored(new Date(Date.now() + 6 * 3_600_000))).teeTimes.size).toBe(4); // Stale, still served.

		const next = respond(fixture);
		expect(await job(next)).toEqual({ status: "skipped", reason: "cooling down after a block" });
		expect(next).not.toHaveBeenCalled();

		const active = await listActiveTargets(t.db);
		const plannable = async (now: Date) =>
			(
				await withoutCoolingDown(
					active,
					(vendor) => (vendor === "golfatx" ? COOLDOWN : undefined),
					(since) => recentlyBlocked(t.db, since),
					now
				)
			).length;
		expect(await plannable(new Date())).toBe(active.length - 1);
		expect(await plannable(new Date(Date.now() + COOLDOWN + 1_000))).toBe(active.length);
	});
});
