import { courses, fetchTargets, listActiveTargets, listCourses } from "@golf-crawl/db";
import { createTestDb } from "@golf-crawl/db/testing";
import type { ParsedTeeTime, RunResult } from "@golf-crawl/core";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { activateCourses } from "./activate";
import { addCourse, type Scrape } from "./add";
import { emptyRow, type ProgressRow } from "./progress";

const teeTime = { startsAt: new Date(), minPlayers: 1, maxPlayers: 4 } as ParsedTeeTime;
const returning = (n: number): Scrape => vi.fn(async () => ({ teeTimes: Array(n).fill(teeTime), offDate: 0, attempts: 1, durationMs: 5 }) as RunResult);

const row = (fields: Partial<ProgressRow>): ProgressRow => ({
	...emptyRow(),
	course_id: "tx-900",
	source_id: "src-900",
	status: "found",
	display_name: "Pecan Valley",
	slug: "pecanValley",
	city: "San Antonio",
	lat: "29.37",
	lng: "-98.43",
	timezone: "America/Chicago",
	vendor: "foreup",
	vendor_config: '{"facilityId":"900","scheduleId":"901"}',
	booking_url: "https://foreupsoftware.com/index.php/booking/900/901",
	...fields,
});

describe("add and activate (PGlite)", () => {
	let t: Awaited<ReturnType<typeof createTestDb>>;
	beforeAll(async () => {
		t = await createTestDb();
	});
	afterAll(() => t.close());

	const course = async (slug: string) =>
		(
			await t.db
				.select({ status: courses.status, sourceId: courses.sourceId, name: courses.name, target: fetchTargets.status, profile: fetchTargets.refreshProfile })
				.from(courses)
				.innerJoin(fetchTargets, eq(fetchTargets.id, courses.targetId))
				.where(eq(courses.slug, slug))
		)[0];

	it("adds a course that returns tee times as pending: not listed, not scraped", async () => {
		const r = row({});
		const outcome = await addCourse(t.db, r, returning(12));
		expect(outcome.status).toBe("added");
		expect(r.status).toBe("added");
		expect(await course("pecanValley")).toEqual({ status: "pending", sourceId: "src-900", name: "Pecan Valley", target: "pending", profile: "standard" });
		expect((await listCourses(t.db)).some((c) => c.slug === "pecanValley")).toBe(false);
		expect((await listActiveTargets(t.db)).some((target) => (target.config as { facilityId?: string }).facilityId === "900")).toBe(false);
	});

	it("re-adding updates the same course rather than duplicating it", async () => {
		await addCourse(t.db, row({ display_name: "Pecan Valley GC" }), returning(3));
		expect((await course("pecanValley"))?.name).toBe("Pecan Valley GC");
		expect(await t.db.select().from(courses).where(eq(courses.sourceId, "src-900"))).toHaveLength(1);
	});

	it("tries a few days before deciding there are no tee times", async () => {
		const scrape = returning(0);
		const r = row({ course_id: "tx-901", source_id: "src-901", slug: "emptyOne", vendor_config: '{"facilityId":"1","scheduleId":"2"}' });
		expect((await addCourse(t.db, r, scrape)).status).toBe("failed");
		expect(scrape).toHaveBeenCalledTimes(3);
		expect(r.note).toContain("no tee times");
		expect(await course("emptyOne")).toBeUndefined();
	});

	it("refuses bad configs, unsupported vendors, failed fetches and taken slugs", async () => {
		const bad = row({ source_id: "x1", slug: "x1", vendor_config: '{"facilityId":"abc"}' });
		expect(await addCourse(t.db, bad, returning(5))).toMatchObject({ status: "failed" });
		expect(bad.note).toContain("doesn't fit foreup");

		expect(await addCourse(t.db, row({ source_id: "x2", slug: "x2", vendor: "golfnow" }), returning(5))).toMatchObject({ status: "unsupported" });
		expect(await addCourse(t.db, row({ source_id: "x3", slug: "x3", vendor: "golfatx" }), returning(5))).toMatchObject({ status: "unsupported" });

		const blocked: Scrape = async () => {
			throw Object.assign(new Error("403"), { kind: "blocked" });
		};
		const down = row({ source_id: "x4", slug: "x4", vendor_config: '{"facilityId":"4","scheduleId":"4"}' });
		expect(await addCourse(t.db, down, blocked)).toMatchObject({ status: "failed" });
		expect(down.note).toContain("blocked");

		const clash = row({ source_id: "x5", slug: "riverside", vendor_config: '{"facilityId":"5","scheduleId":"5"}' });
		expect(await addCourse(t.db, clash, returning(5))).toMatchObject({ status: "failed" });
		expect(clash.note).toContain("belongs to another course");
	});

	it("marks browser vendors expensive and only activates them when told", async () => {
		const ez = row({
			source_id: "src-ez",
			slug: "ezOne",
			vendor: "ezlinks",
			vendor_config: '{"facilityUrl":"https://ezone.ezlinksgolf.com","facilityId":321}',
		});
		expect((await addCourse(t.db, ez, returning(2))).status).toBe("added");
		expect((await course("ezOne"))?.profile).toBe("expensive");
		await expect(activateCourses(t.db, ["ezOne"])).rejects.toThrow("--expensive");
		expect((await course("ezOne"))?.status).toBe("pending");
	});

	it("activate lists the course and starts the worker on it; unknown slugs change nothing", async () => {
		await expect(activateCourses(t.db, ["pecanValley", "nope"])).rejects.toThrow("nope: not in the database");
		expect((await course("pecanValley"))?.status).toBe("pending");

		await activateCourses(t.db, ["pecanValley"]);
		expect(await course("pecanValley")).toMatchObject({ status: "active", target: "active" });
		expect((await listCourses(t.db)).some((c) => c.slug === "pecanValley")).toBe(true);
	});
});
