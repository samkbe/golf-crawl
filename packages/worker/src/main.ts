/**
 * The scrape worker: one long-running process.
 *   - A pg-boss cron job runs the planner every minute, which enqueues due (target, date) jobs.
 *   - One queue per vendor, worked by a few slots with a pause between jobs (the rate limit).
 * pg-boss keeps its tables in the `pgboss` schema of the same database.
 *
 * Env:
 *   DATABASE_URL  Neon's direct (unpooled) connection string: pg-boss relies on session
 *                 features that PgBouncer's transaction mode does not support.
 *   BROWSER_SERVICE_URL, BROWSER_SERVICE_API_KEY  For EzLinks, ChronoGolf and Golf ATX. Without them
 *                 those jobs are recorded as config errors and everything else still runs.
 *   DECODO_PROXY_HOST, DECODO_PROXY_PORT, DECODO_PROXY_USERNAME, DECODO_PROXY_PASSWORD
 *                 For vendors with `proxy: true` in queues.ts. Without them those go direct.
 */
import { MAX_REFRESH_INTERVAL_MS, type BrowserServiceConfig, type SupportedVendor } from "@golf-crawl/core";
import { createDb, lastAttempts, listActiveTargets, recentlyBlocked } from "@golf-crawl/db";
import PgBoss from "pg-boss";
import { handleAndLog, type ScrapeJobData } from "./handler";
import { log } from "./log";
import { planDue, withoutCoolingDown } from "./plan";
import { createProxyFetch, proxyUrlFromEnv } from "./proxy";
import { PLAN_QUEUE, VENDOR_QUEUES, scrapeQueue } from "./queues";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const { db, close } = createDb(url, { max: 10 });
const boss = new PgBoss({ connectionString: url, max: 5, schema: "pgboss" });
boss.on("error", (error) => log("error", "pgboss", { error: String(error) }));

const browserService: BrowserServiceConfig | undefined =
	process.env.BROWSER_SERVICE_URL && process.env.BROWSER_SERVICE_API_KEY
		? { url: process.env.BROWSER_SERVICE_URL, apiKey: process.env.BROWSER_SERVICE_API_KEY }
		: undefined;

const proxyUrl = proxyUrlFromEnv();
const proxyFetch = proxyUrl ? createProxyFetch(proxyUrl) : undefined;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const vendors = Object.keys(VENDOR_QUEUES) as SupportedVendor[];

async function plan() {
	const now = new Date();
	const [active, attempts] = await Promise.all([
		listActiveTargets(db),
		lastAttempts(db, new Date(now.getTime() - MAX_REFRESH_INTERVAL_MS)),
	]);
	const targets = await withoutCoolingDown(
		active,
		(vendor) => VENDOR_QUEUES[vendor as SupportedVendor]?.blockCooldownMs,
		(since) => recentlyBlocked(db, since),
		now
	);
	const due = planDue(targets, attempts, now);
	if (due.length > 0) {
		await boss.insert(
			due.map((job) => ({
				name: scrapeQueue(job.vendor),
				data: { targetId: job.targetId, localDate: job.localDate } satisfies ScrapeJobData,
				// With the "stately" policy, at most one queued job per key: re-planning a backlog is a no-op.
				singletonKey: `${job.targetId}|${job.localDate}`,
				// Sooner dates first when a queue is backed up.
				priority: 13 - job.dayOffset,
				expireInSeconds: 120,
			}))
		);
	}
	log("info", "plan", { targets: targets.length, coolingDown: active.length - targets.length, due: due.length, ms: Date.now() - now.getTime() });
}

await boss.start();

await boss.createQueue(PLAN_QUEUE, { name: PLAN_QUEUE, policy: "singleton", retryLimit: 0 });
for (const vendor of vendors) {
	const name = scrapeQueue(vendor);
	// Retries happen inside the runner; a failed job just waits for the next planning cycle.
	await boss.createQueue(name, { name, policy: "stately", retryLimit: 0, retentionHours: 6 });
}
await boss.schedule(PLAN_QUEUE, "* * * * *");

await boss.work(PLAN_QUEUE, { pollingIntervalSeconds: 5 }, async () => {
	try {
		await plan();
	} catch (error) {
		log("error", "plan", { error: String(error) });
		throw error;
	}
});

for (const vendor of vendors) {
	const { concurrency, gapMs, run, proxy, blockCooldownMs } = VENDOR_QUEUES[vendor];
	const fetch = proxy ? proxyFetch : undefined;
	for (let slot = 0; slot < concurrency; slot++) {
		await boss.work<ScrapeJobData>(
			scrapeQueue(vendor),
			{ batchSize: 1, pollingIntervalSeconds: 2, priority: true },
			async ([job]) => {
				if (!job) return;
				try {
					await handleAndLog(db, job.data, { ...run, browserService, fetch, blockCooldownMs, onlyIfDue: true });
				} finally {
					await sleep(gapMs);
				}
			}
		);
	}
}

const proxied = vendors.filter((v) => VENDOR_QUEUES[v].proxy);
log("info", "worker started", { vendors, browserService: Boolean(browserService), proxied: proxyFetch ? proxied : [] });
if (!proxyFetch && proxied.length > 0) {
	log("warn", "proxy not configured", { vendors: proxied, note: "these vendors go direct and may be blocked" });
}
await plan(); // Don't wait up to a minute for the first cron tick.

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
	process.on(signal, async () => {
		if (stopping) return;
		stopping = true;
		log("info", "worker stopping", { signal });
		await boss.stop({ graceful: true, timeout: 30_000 });
		await close();
		process.exit(0);
	});
}
