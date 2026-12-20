import { getAdapter, type Vendor } from "@golf-crawl/core";
import { courses, fetchTargets, type AnyDb } from "@golf-crawl/db";
import { eq, inArray } from "drizzle-orm";
import { EXPENSIVE } from "./add";

export interface ActivateOptions {
	/** Allow browser-and-proxy vendors (EzLinks, ChronoGolf), which cost money per scrape. */
	expensive?: boolean;
}

/**
 * Lists courses on the site and starts the worker scraping them. Onboarded courses have no
 * live scraper in the app, so the worker is their only source: both flip together.
 * Returns the slugs activated; throws (changing nothing) if any can't be.
 */
export async function activateCourses(db: AnyDb, slugs: string[], options: ActivateOptions = {}): Promise<string[]> {
	if (slugs.length === 0) return [];
	const rows = await db
		.select({ slug: courses.slug, targetId: courses.targetId, vendor: fetchTargets.vendor })
		.from(courses)
		.innerJoin(fetchTargets, eq(fetchTargets.id, courses.targetId))
		.where(inArray(courses.slug, slugs));

	const problems: string[] = [];
	for (const slug of slugs) {
		const row = rows.find((r) => r.slug === slug);
		if (!row) problems.push(`${slug}: not in the database`);
		else if (!getAdapter(row.vendor as Vendor)) problems.push(`${slug}: ${row.vendor} has no worker adapter`);
		else if (EXPENSIVE.has(row.vendor as Vendor) && !options.expensive)
			problems.push(`${slug}: ${row.vendor} scrapes cost proxy money; pass --expensive to accept`);
	}
	if (problems.length) throw new Error(problems.join("\n"));

	await db.transaction(async (tx) => {
		await tx.update(courses).set({ status: "active" }).where(inArray(courses.slug, slugs));
		await tx
			.update(fetchTargets)
			.set({ status: "active" })
			.where(inArray(fetchTargets.id, [...new Set(rows.map((r) => r.targetId))]));
	});
	return slugs;
}
