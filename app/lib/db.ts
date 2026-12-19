import "server-only";
import { createDb } from "@golf-crawl/db";

let db: ReturnType<typeof createDb>["db"] | undefined;

/** One small pool per function instance. Use Neon's pooled connection string in Vercel. */
export function getDb() {
	db ??= createDb(process.env.DATABASE_URL, { max: 3 }).db;
	return db;
}
