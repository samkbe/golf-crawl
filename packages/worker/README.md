# @golf-crawl/worker

Keeps tee times in Postgres fresh. One long-running Node process:

- **Planner**: a pg-boss cron job every minute. For each active fetch target and each of the next 14 local dates, it enqueues a scrape if the last attempt is older than that date's refresh tier (`refreshIntervalMs` in `@golf-crawl/core`).
- **Which courses**: only active fetch targets. ForeUp, TeeItUp and GolfBack are active. EzLinks, ChronoGolf and Golf ATX have adapters (they call the browser service) but are seeded paused, so the app keeps scraping them live on demand. Once Golf ATX is active the app never scrapes it live: it serves the last good data even when stale. Set a target to `active` to hand it to the worker, and set `BROWSER_SERVICE_URL` / `BROWSER_SERVICE_API_KEY`.
- **Vendor queues**: `scrape-foreup`, `scrape-teeitup` and `scrape-golfback` (plus `scrape-ezlinks`, `scrape-chronogolf` and `scrape-golfatx`, idle while those targets are paused). Each has a few worker slots with a pause between jobs (`src/queues.ts`); that is the rate limit. A queued job per (target, date) is deduplicated, so a backlog never piles up. After a block, Golf ATX is left alone for 15 minutes (`blockCooldownMs`).
- **Jobs**: `runScrape` (timeouts and retries), then either `replaceSnapshot` (atomic swap of that target's rows for the date) or `recordFailure` (last good data is kept). Every job writes a `scrape_runs` row and one JSON log line.

## Run

```sh
# Neon: use the direct (unpooled) connection string here. pg-boss needs session features.
export DATABASE_URL=postgres://...
npm run db:migrate -w @golf-crawl/db
npm run db:seed -w @golf-crawl/db
npm start -w @golf-crawl/worker
```

## Deploy (Railway)

The image is `packages/worker/Dockerfile`, built from the repo root. On start it runs migrations and the seed (both idempotent), then the worker. Service settings:

- **Source:** this repo, root directory empty (the build needs the whole monorepo).
- **Variables:** `DATABASE_URL` = Neon's direct (unpooled) URL; `RAILWAY_DOCKERFILE_PATH=packages/worker/Dockerfile`.
- **Watch paths:** `packages/core/**`, `packages/db/**`, `packages/worker/**`, `package-lock.json`, so app-only commits don't redeploy it.
- **Replicas:** 1. No public domain or healthcheck; it serves nothing.

pg-boss creates its own tables in the `pgboss` schema on first start. SIGTERM stops it gracefully (in-flight jobs get 30s).

The Next app reads with `getTeeTimes` using Neon's **pooled** URL, and falls back to live scraping for any course whose stored data is missing or stale.
