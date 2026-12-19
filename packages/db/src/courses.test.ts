import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listCourses } from "./queries";
import { courses, fetchTargets } from "./schema";
import { seed } from "./seed";
import { seedTargets } from "./seed-data";
import { createTestDb } from "./testing";

describe("the site's course list (PGlite)", () => {
	let t: Awaited<ReturnType<typeof createTestDb>>;
	beforeAll(async () => {
		t = await createTestDb();
	});
	afterAll(() => t.close());

	it("lists every seeded course, with coordinates, sorted by name", async () => {
		const listed = await listCourses(t.db);
		const seeded = seedTargets.flatMap((target) => target.courses);
		expect(listed.map((c) => c.slug).sort()).toEqual(seeded.map((c) => c.slug).sort());
		expect(listed.map((c) => c.name)).toEqual([...listed.map((c) => c.name)].sort((a, b) => a.localeCompare(b)));
		const lions = listed.find((c) => c.slug === "lions");
		expect(lions).toMatchObject({ name: "Lions", city: "Austin", state: "TX" });
		expect(lions?.lat).toBeCloseTo(30.2857);
	});

	it("includes courses whose vendor has no worker adapter, with a paused target", async () => {
		const [row] = await t.db
			.select({ vendor: fetchTargets.vendor, status: fetchTargets.status })
			.from(courses)
			.innerJoin(fetchTargets, eq(fetchTargets.id, courses.targetId))
			.where(eq(courses.slug, "kissingTree"));
		expect(row).toEqual({ vendor: "golfwithaccess", status: "paused" });
		expect((await listCourses(t.db)).some((c) => c.slug === "kissingTree")).toBe(true);
	});

	it("hides pending courses and courses without coordinates", async () => {
		await t.db.update(courses).set({ status: "pending" }).where(eq(courses.slug, "riverside"));
		await t.db.update(courses).set({ lat: null }).where(eq(courses.slug, "colovista"));
		const slugs = (await listCourses(t.db)).map((c) => c.slug);
		expect(slugs).not.toContain("riverside");
		expect(slugs).not.toContain("colovista");
	});

	it("keeps a hand-set status when re-seeding, but restores seeded coordinates", async () => {
		await seed(t.db);
		const [riverside] = await t.db.select({ status: courses.status }).from(courses).where(eq(courses.slug, "riverside"));
		const [colovista] = await t.db.select({ lat: courses.lat }).from(courses).where(eq(courses.slug, "colovista"));
		expect(riverside?.status).toBe("pending");
		expect(colovista?.lat).toBeCloseTo(30.1078);
	});

	it("refuses an adapter-less target that isn't paused", async () => {
		const target = seedTargets.find((s) => s.vendor === "clubprophet")!;
		await expect(seed(t.db, [{ ...target, status: "active" }])).rejects.toThrow(/must be paused/);
	});
});
