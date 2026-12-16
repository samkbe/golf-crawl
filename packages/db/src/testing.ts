import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import * as schema from "./schema";
import { seed } from "./seed";

const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));

/** An in-process Postgres with migrations applied (and seeded unless told otherwise). For tests only. */
export async function createTestDb({ seeded = true } = {}) {
	const client = new PGlite();
	const db = drizzle(client, { schema });
	await migrate(db, { migrationsFolder });
	if (seeded) await seed(db);
	return { db, close: () => client.close() };
}
