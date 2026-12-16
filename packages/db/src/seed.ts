import { adapters } from "@golf-crawl/core";
import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { courses, fetchTargets } from "./schema";
import { seedTargets, type SeedTarget } from "./seed-data";

/** Idempotent: upserts targets and their courses. Works with any Drizzle Postgres driver. */
export async function seed(db: PgDatabase<PgQueryResultHKT, typeof schema>, targets: SeedTarget[] = seedTargets) {
	for (const target of targets) {
		const config = adapters[target.vendor].configSchema.parse(target.config);

		const [row] = await db
			.insert(fetchTargets)
			.values({
				vendor: target.vendor,
				config,
				timezone: target.timezone,
				refreshProfile: target.refreshProfile ?? "standard",
				status: target.status ?? "active",
			})
			.onConflictDoUpdate({
				target: [fetchTargets.vendor, fetchTargets.config],
				set: { timezone: target.timezone, refreshProfile: target.refreshProfile ?? "standard" },
			})
			.returning({ id: fetchTargets.id });

		for (const course of target.courses) {
			await db
				.insert(courses)
				.values({ ...course, vendorCourseKey: course.vendorCourseKey ?? null, targetId: row!.id })
				.onConflictDoUpdate({
					target: courses.slug,
					set: { name: course.name, city: course.city, state: course.state, targetId: sql`excluded.target_id` },
				});
		}
	}
}
