import { MAX_REFRESH_INTERVAL_MS, ScrapeError, getAdapter, runScrape, type RunOptions } from "@golf-crawl/core";
import { getTarget, lastAttempts, recentlyBlocked, recordFailure, replaceSnapshot, type AnyDb, type FailureStatus } from "@golf-crawl/db";
import { log } from "./log";
import { planDue } from "./plan";

export type ScrapeJobData = { targetId: string; localDate: string };

export type JobOptions = RunOptions & {
	/** Skip the job if this target was blocked within this time. */
	blockCooldownMs?: number;
	/**
	 * Skip the job if its date no longer needs a scrape. The planner runs every minute and can't see
	 * a scrape still in progress, so it queues that date again; without this, slow vendors run twice.
	 */
	onlyIfDue?: boolean;
};

export type JobOutcome =
	| { status: "ok"; count: number; unmatched: number; offDate: number; attempts: number; durationMs: number }
	| { status: FailureStatus; attempts: number; durationMs: number; error: string }
	| { status: "skipped"; reason: string };

/**
 * Scrapes one target for one date and records the result. Scrape failures are recorded and
 * returned, not thrown: the runner already retried, and the planner will try again on the
 * next cycle. Only infrastructure errors (e.g. the database) throw.
 */
export async function handleScrapeJob(db: AnyDb, job: ScrapeJobData, options: JobOptions = {}): Promise<JobOutcome> {
	const target = await getTarget(db, job.targetId);
	if (!target) return { status: "skipped", reason: "target not found" };
	if (target.status !== "active") return { status: "skipped", reason: `target is ${target.status}` };

	const startedAt = new Date();
	if (options.onlyIfDue) {
		const attempts = await lastAttempts(db, new Date(startedAt.getTime() - MAX_REFRESH_INTERVAL_MS));
		const due = planDue([target], attempts, startedAt).some((d) => d.localDate === job.localDate);
		if (!due) return { status: "skipped", reason: "not due" };
	}
	if (options.blockCooldownMs) {
		const blocked = await recentlyBlocked(db, new Date(startedAt.getTime() - options.blockCooldownMs));
		if (blocked.has(target.id)) return { status: "skipped", reason: "cooling down after a block" };
	}

	const base = { targetId: target.id, localDate: job.localDate, startedAt };
	const adapter = getAdapter(target.vendor);

	if (!adapter) {
		const error = `No adapter for vendor ${target.vendor}`;
		await recordFailure(db, { ...base, durationMs: 0, attempts: 0, status: "config", errorMessage: error });
		return { status: "config", attempts: 0, durationMs: 0, error };
	}

	try {
		const result = await runScrape(
			adapter,
			{ config: target.config, date: job.localDate, timezone: target.timezone },
			options
		);
		const { unmatched } = await replaceSnapshot(db, { ...base, ...result });
		return {
			status: "ok",
			count: result.teeTimes.length - unmatched,
			unmatched,
			offDate: result.offDate,
			attempts: result.attempts,
			durationMs: result.durationMs,
		};
	} catch (error) {
		if (!(error instanceof ScrapeError)) throw error;
		const attempts = (error as ScrapeError & { attempts?: number }).attempts ?? 1;
		const durationMs = Date.now() - startedAt.getTime();
		const message = error.status ? `${error.message} (HTTP ${error.status})` : error.message;
		await recordFailure(db, { ...base, durationMs, attempts, status: error.kind, errorMessage: message });
		return { status: error.kind, attempts, durationMs, error: message };
	}
}

/** Runs the job and emits one structured log line per job, whatever the outcome. */
export async function handleAndLog(db: AnyDb, job: ScrapeJobData, options?: JobOptions) {
	try {
		const outcome = await handleScrapeJob(db, job, options);
		log(outcome.status === "ok" || outcome.status === "skipped" ? "info" : "warn", "scrape", { ...job, ...outcome });
		return outcome;
	} catch (error) {
		log("error", "scrape", { ...job, status: "crash", error: String(error) });
		throw error;
	}
}
