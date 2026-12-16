import type { ParsedTeeTime } from "@golf-crawl/core";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { courses, fetchTargets, scrapeRuns, teeTimes } from "./schema";

export type AnyDb = PgDatabase<PgQueryResultHKT, typeof schema>;

type RunMeta = {
	targetId: string;
	/** Local course date, YYYY-MM-DD. */
	localDate: string;
	startedAt: Date;
	durationMs: number;
	attempts: number;
};

export type FailureStatus = Exclude<(typeof schema.runStatusEnum.enumValues)[number], "ok">;

/**
 * Records a successful run and replaces the target's tee times for that date, atomically.
 * Rows whose courseKey matches no course of the target are dropped and counted.
 */
export async function replaceSnapshot(db: AnyDb, run: RunMeta & { teeTimes: ParsedTeeTime[] }) {
	return db.transaction(async (tx) => {
		const targetCourses = await tx
			.select({ id: courses.id, key: courses.vendorCourseKey })
			.from(courses)
			.where(eq(courses.targetId, run.targetId));
		const courseIdByKey = new Map(targetCourses.map((c) => [c.key ?? null, c.id]));
		const singleCourseId = targetCourses.length === 1 ? targetCourses[0]!.id : undefined;

		const [runRow] = await tx
			.insert(scrapeRuns)
			.values({
				targetId: run.targetId,
				localDate: run.localDate,
				startedAt: run.startedAt,
				durationMs: run.durationMs,
				attempts: run.attempts,
				status: "ok",
				resultCount: run.teeTimes.length,
			})
			.returning({ id: scrapeRuns.id });
		const runId = runRow!.id;

		// Duplicates (same course, start and hole count) can appear when a vendor lists one slot twice; keep the first.
		const seen = new Set<string>();
		const rows: (typeof teeTimes.$inferInsert)[] = [];
		let unmatched = 0;
		for (const t of run.teeTimes) {
			const courseId = singleCourseId ?? courseIdByKey.get(t.courseKey ?? null);
			if (!courseId) {
				unmatched++;
				continue;
			}
			const key = `${courseId}|${t.startsAt.toISOString()}|${t.holes}`;
			if (seen.has(key)) continue;
			seen.add(key);
			rows.push({
				courseId,
				localDate: run.localDate,
				startsAt: t.startsAt,
				holes: t.holes,
				minPlayers: t.minPlayers,
				maxPlayers: t.maxPlayers,
				priceCents: t.priceCents,
				bookingUrl: t.bookingUrl,
				runId,
			});
		}

		if (targetCourses.length > 0) {
			await tx.delete(teeTimes).where(
				and(
					inArray(
						teeTimes.courseId,
						targetCourses.map((c) => c.id)
					),
					eq(teeTimes.localDate, run.localDate)
				)
			);
		}
		// Chunked to stay well under Postgres' 65535 bind-parameter limit.
		for (let i = 0; i < rows.length; i += 1000) {
			await tx.insert(teeTimes).values(rows.slice(i, i + 1000));
		}

		await tx
			.update(fetchTargets)
			.set({ lastSuccessAt: sql`now()`, consecutiveFailures: 0 })
			.where(eq(fetchTargets.id, run.targetId));

		return { runId, inserted: rows.length, unmatched };
	});
}

/** Records a failed run. The target's existing tee times are left alone: last good data wins. */
export async function recordFailure(db: AnyDb, run: RunMeta & { status: FailureStatus; errorMessage: string }) {
	return db.transaction(async (tx) => {
		const [runRow] = await tx
			.insert(scrapeRuns)
			.values({
				targetId: run.targetId,
				localDate: run.localDate,
				startedAt: run.startedAt,
				durationMs: run.durationMs,
				attempts: run.attempts,
				status: run.status,
				errorMessage: run.errorMessage.slice(0, 2000),
			})
			.returning({ id: scrapeRuns.id });
		await tx
			.update(fetchTargets)
			.set({ consecutiveFailures: sql`${fetchTargets.consecutiveFailures} + 1` })
			.where(eq(fetchTargets.id, run.targetId));
		return { runId: runRow!.id };
	});
}
