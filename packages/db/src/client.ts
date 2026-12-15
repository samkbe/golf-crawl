import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export interface CreateDbOptions {
	/** Pool size. Keep small in serverless functions, where each instance has its own pool. */
	max?: number;
}

/**
 * Works with both of Neon's connection strings. Prepared statements are off so the
 * pooled (PgBouncer, transaction mode) URL is safe to use too.
 */
export function createDb(url = process.env.DATABASE_URL, { max = 10 }: CreateDbOptions = {}) {
	if (!url) throw new Error("DATABASE_URL is not set");
	const client = postgres(url, { max, prepare: false });
	return { db: drizzle(client, { schema }), close: () => client.end() };
}

export type Db = ReturnType<typeof createDb>["db"];
