import { getAdapter } from "@golf-crawl/core";
import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { courses, fetchTargets } from "./schema";
import { seedTargets, type SeedTarget } from "./seed-data";

/**
 * Idempotent: upserts targets and their courses. Works with any Drizzle Postgres driver.
 * Name, city and coordinates follow the seed; statuses are only set on insert, so a course
 * or target someone changed by hand keeps its status.
 */
export async function seed(db: PgDatabase<PgQueryResultHKT, typeof schema>, targets: SeedTarget[] = seedTargets) {
	for (const target of targets) {
		const adapter = getAdapter(target.vendor);
		if (!adapter && target.status !== "paused") {
			throw new Error(`${target.vendor} has no worker adapter, so its target must be paused`);
		}
		// Without an adapter there's no schema to check; the config is kept for when one exists.
		const config = adapter ? adapter.configSchema.parse(target.config) : target.config;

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
				.values({
					...course,
					vendorCourseKey: course.vendorCourseKey ?? null,
					sourceId: course.sourceId ?? null,
					status: course.status ?? "active",
					targetId: row!.id,
				})
				.onConflictDoUpdate({
					target: courses.slug,
					set: {
						name: course.name,
						city: course.city,
						state: course.state,
						lat: course.lat,
						lng: course.lng,
						sourceId: course.sourceId ?? null,
						targetId: sql`excluded.target_id`,
					},
				});
		}
	}
}
