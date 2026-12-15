# Scrape worker. Build from the repo root: docker build -f packages/worker/Dockerfile .
FROM node:22-slim

WORKDIR /app

# Manifests first so the install layer is cached until dependencies change.
# Only the worker and db workspaces are installed: no Next.js, no Puppeteer.
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/worker/package.json packages/worker/
RUN npm ci --workspace=@golf-crawl/worker --workspace=@golf-crawl/db --include-workspace-root=false --no-audit --no-fund

COPY packages/core packages/core
COPY packages/db packages/db
COPY packages/worker packages/worker

# On start: apply migrations and upsert seed targets (both idempotent), then exec the worker
# so Node replaces the shell as PID 1 and SIGTERM reaches its graceful shutdown.
CMD ["sh", "-c", "npm run db:migrate -w @golf-crawl/db && npm run db:seed -w @golf-crawl/db && exec node --import tsx packages/worker/src/main.ts"]
