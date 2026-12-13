# @golf-crawl/worker

Keeps tee times in Postgres fresh. One long-running Node process:

- **Planner**: a pg-boss cron job every minute. For each active fetch target and each of the next 14 local dates, it enqueues a scrape if the last attempt is older than that date's refresh tier (`refreshIntervalMs` in `@golf-crawl/core`).
- **Which courses**: only active fetch targets. ForeUp, TeeItUp and GolfBack are active. EzLinks and ChronoGolf have adapters (they call the browser service) but are seeded paused, so the app keeps scraping them live on demand. Set a target to `active` to hand it to the worker, and set `BROWSER_SERVICE_URL` / `BROWSER_SERVICE_API_KEY`.
- **Vendor queues**: `scrape-foreup`, `scrape-teeitup` and `scrape-golfback` (plus `scrape-ezlinks` and `scrape-chronogolf`, idle while those targets are paused). Each has a few worker slots with a pause between jobs (`src/queues.ts`); that is the rate limit. A queued job per (target, date) is deduplicated, so a backlog never piles up.
- **Jobs**: `runScrape` (timeouts and retries), then either `replaceSnapshot` (atomic swap of that target's rows for the date) or `recordFailure` (last good data is kept). Every job writes a `scrape_runs` row and one JSON log line.

## Run

```sh
# Neon: use the direct (unpooled) connection string here. pg-boss needs session features.
export DATABASE_URL=postgres://...
npm run db:migrate -w @golf-crawl/db
npm run db:seed -w @golf-crawl/db
npm start -w @golf-crawl/worker
```

pg-boss creates its own tables in the `pgboss` schema on first start. SIGTERM stops it gracefully (in-flight jobs get 30s).

The Next app reads with `getTeeTimes` using Neon's **pooled** URL, and falls back to live scraping for any course whose stored data is missing or stale.
