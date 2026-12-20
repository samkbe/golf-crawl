import { addDays, getAdapter, localToday, runScrape, type RunOptions, type RunResult, type Vendor } from "@golf-crawl/core";
import { courses, fetchTargets, type AnyDb } from "@golf-crawl/db";
import { and, eq, sql } from "drizzle-orm";
import { update, vendorConfig, type ProgressRow } from "./progress";

/** Vendors scraped through the browser service and proxy: worth it, but costly per scrape. */
export const EXPENSIVE: ReadonlySet<Vendor> = new Set(["ezlinks", "chronogolf"]);

/** Days ahead to test: a course with nothing open tomorrow may still have times later in the week. */
const TEST_DAYS = [1, 3, 6];

export type Scrape = (vendor: Vendor, config: unknown, date: string, timezone: string) => Promise<RunResult>;

export function liveScrape(options: RunOptions = {}): Scrape {
	return (vendor, config, date, timezone) => runScrape(getAdapter(vendor)!, { config, date, timezone }, { maxAttempts: 2, ...options });
}

export interface AddOutcome {
	status: "added" | "failed" | "unsupported";
	note: string;
}

/**
 * Test-fetches a `found` row through its vendor's adapter and, if tee times come back, adds
 * it to the database as a pending course with a pending target. Nothing is shown on the site
 * or scraped by the worker until `activate`. Re-adding the same course updates it in place.
 */
export async function addCourse(db: AnyDb, row: ProgressRow, scrape: Scrape, now = new Date()): Promise<AddOutcome> {
	let outcome: AddOutcome;
	try {
		outcome = await tryAdd(db, row, scrape, now);
	} catch (error) {
		// e.g. a second listing of a course whose booking target is already taken by another row.
		outcome = { status: "failed", note: `database: ${error instanceof Error ? error.message.slice(0, 200) : error}` };
	}
	update(row, { status: outcome.status, note: outcome.note }, now);
	return outcome;
}

async function tryAdd(db: AnyDb, row: ProgressRow, scrape: Scrape, now: Date): Promise<AddOutcome> {
	const vendor = row.vendor as Vendor;
	const adapter = getAdapter(vendor);
	if (!adapter || vendor === "golfatx") return { status: "unsupported", note: `no worker adapter for ${row.vendor || "(no vendor)"}` };

	let config: unknown;
	try {
		config = adapter.configSchema.parse(vendorConfig(row));
	} catch (error) {
		return { status: "failed", note: `vendor_config doesn't fit ${vendor}: ${error instanceof Error ? error.message.replace(/\s+/g, " ").slice(0, 200) : error}` };
	}
	const lat = Number(row.lat);
	const lng = Number(row.lng);
	if (!row.slug || !row.display_name || !Number.isFinite(lat) || !Number.isFinite(lng) || !row.lat || !row.lng) {
		return { status: "failed", note: "slug, display_name, lat and lng are required" };
	}
	const timezone = row.timezone || "America/Chicago";

	const today = localToday(timezone, now);
	const results: string[] = [];
	let total = 0;
	let anyOk = false;
	for (const days of TEST_DAYS) {
		const date = addDays(today, days);
		try {
			const { teeTimes } = await scrape(vendor, config, date, timezone);
			anyOk = true;
			total += teeTimes.length;
			results.push(`${date}: ${teeTimes.length}`);
			if (teeTimes.length > 0) break; // One good day is enough proof.
		} catch (error) {
			const kind = (error as { kind?: string }).kind;
			results.push(`${date}: ${kind ?? "error"} (${error instanceof Error ? error.message.slice(0, 120) : error})`);
		}
	}
	if (!anyOk) return { status: "failed", note: `test fetch failed: ${results.join("; ")}` };
	if (total === 0) return { status: "failed", note: `fetched but no tee times (wrong IDs or booking class?): ${results.join("; ")}` };

	const slugOwner = await db.select({ sourceId: courses.sourceId }).from(courses).where(eq(courses.slug, row.slug));
	if (slugOwner[0] && slugOwner[0].sourceId !== row.source_id) {
		return { status: "failed", note: `slug ${row.slug} belongs to another course; pick another` };
	}

	await db.transaction(async (tx) => {
		const [inserted] = await tx
			.insert(fetchTargets)
			.values({
				vendor,
				config,
				timezone,
				status: "pending",
				refreshProfile: EXPENSIVE.has(vendor) ? "expensive" : "standard",
			})
			.onConflictDoNothing({ target: [fetchTargets.vendor, fetchTargets.config] })
			.returning({ id: fetchTargets.id });
		const targetId =
			inserted?.id ??
			(
				await tx
					.select({ id: fetchTargets.id })
					.from(fetchTargets)
					.where(and(eq(fetchTargets.vendor, vendor), eq(fetchTargets.config, sql`${JSON.stringify(config)}::jsonb`)))
			)[0]!.id;

		const values = {
			slug: row.slug,
			name: row.display_name,
			city: row.city || null,
			state: "TX",
			lat,
			lng,
			bookingUrl: row.booking_url || null,
			targetId,
		};
		await tx
			.insert(courses)
			.values({ ...values, sourceId: row.source_id, status: "pending" })
			.onConflictDoUpdate({ target: courses.sourceId, set: values });
	});

	return { status: "added", note: `test fetch ok (${results.join("; ")}); pending until activated` };
}
