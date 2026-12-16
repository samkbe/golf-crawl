import { PGlite } from "@electric-sql/pglite";
import { count, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import * as schema from "./schema";
import { seed } from "./seed";
import { seedTargets } from "./seed-data";

const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));

describe("migrations + seed (PGlite)", () => {
	const client = new PGlite();
	const db = drizzle(client, { schema });

	beforeAll(async () => {
		await migrate(db, { migrationsFolder });
	});
	afterAll(() => client.close());

	it("seeds every target and course, and is idempotent", async () => {
		await seed(db);
		await seed(db);
		const [targets] = await db.select({ n: count() }).from(schema.fetchTargets);
		const [courseCount] = await db.select({ n: count() }).from(schema.courses);
		expect(targets?.n).toBe(seedTargets.length);
		expect(courseCount?.n).toBe(seedTargets.flatMap((t) => t.courses).length);
	});

	it("stores parsed config, including adapter defaults", async () => {
		const [shadowglen] = await db
			.select({ config: schema.fetchTargets.config })
			.from(schema.fetchTargets)
			.innerJoin(schema.courses, eq(schema.courses.targetId, schema.fetchTargets.id))
			.where(eq(schema.courses.slug, "shadowGlen"));
		expect(shadowglen?.config).toEqual({ alias: "shadowglen-golf-club", facilityId: "591", domain: "teeitup.com" });
	});

	it("rejects a duplicate tee time for the same course, start and hole count", async () => {
		const [course] = await db.select().from(schema.courses).limit(1);
		const [run] = await db
			.insert(schema.scrapeRuns)
			.values({ targetId: course!.targetId, localDate: "2026-12-13", status: "ok" })
			.returning();
		const row = {
			courseId: course!.id,
			localDate: "2026-12-13",
			startsAt: new Date("2026-12-13T16:00:00Z"),
			holes: null,
			minPlayers: 1,
			maxPlayers: 4,
			runId: run!.id,
		};
		await db.insert(schema.teeTimes).values(row);
		// holes is null on both rows: NULLS NOT DISTINCT still treats them as duplicates.
		await expect(db.insert(schema.teeTimes).values(row)).rejects.toThrow();
	});
});
