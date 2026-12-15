/** Usage: DATABASE_URL=... npm run db:seed -w @golf-crawl/db */
import { createDb } from "./client";
import { seed } from "./seed";
import { seedTargets } from "./seed-data";

const { db, close } = createDb();
try {
	await seed(db);
	console.log(`Seeded ${seedTargets.length} fetch targets.`);
} finally {
	await close();
}
