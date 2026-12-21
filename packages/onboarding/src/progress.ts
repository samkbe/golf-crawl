import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseCsv, writeCsv } from "./csv";

/**
 * The onboarding progress file: one row per course in the source list. Agents and the
 * probe write research here; only `add` and `activate` touch the database.
 */
export const DEFAULT_PROGRESS_PATH = fileURLToPath(new URL("../data/texas.csv", import.meta.url));

export const STATUSES = [
	"todo", // Not researched yet.
	"skipped", // Not for the site: private, semi-private, military, closed, or not a golf course.
	"needs_research", // A lead (usually the vendor) but not enough to add it.
	"found", // vendor + complete vendor_config: ready for `add`.
	"unsupported", // Books online through a system we have no scraper for (vendor says which).
	"no_online_booking", // Phone or walk-up only.
	"failed", // `add` tried and the test fetch failed or found no tee times (note says why).
	"added", // In the database as pending: check it, then `activate`.
	"live", // Active on the site.
] as const;
export type Status = (typeof STATUSES)[number];

/** Columns from the source list, refreshed on every import. */
export const SOURCE_COLUMNS = [
	"course_id",
	"source_id",
	"name",
	"course_type",
	"type_confidence",
	"city",
	"county",
	"metro",
	"lat",
	"lng",
	"website",
	"phone",
	"holes",
] as const;

/** Columns onboarding owns. Import fills them once and never overwrites them. */
export const RESEARCH_COLUMNS = [
	"status",
	"display_name",
	"slug",
	"timezone",
	"vendor",
	"vendor_config",
	"booking_url",
	"note",
	/** Google Places ID of the course, from discover. */
	"place_id",
	"updated_at",
] as const;

export const COLUMNS = [...SOURCE_COLUMNS, ...RESEARCH_COLUMNS] as const;
export type Column = (typeof COLUMNS)[number];
export type ProgressRow = Record<Column, string>;

export function emptyRow(): ProgressRow {
	return Object.fromEntries(COLUMNS.map((c) => [c, ""])) as ProgressRow;
}

export function readProgress(path = DEFAULT_PROGRESS_PATH): ProgressRow[] {
	if (!existsSync(path)) return [];
	return parseCsv(readFileSync(path, "utf8")).map((r) => ({ ...emptyRow(), ...r }) as ProgressRow);
}

export function writeProgress(rows: ProgressRow[], path = DEFAULT_PROGRESS_PATH) {
	writeFileSync(path, writeCsv(COLUMNS, rows));
}

/** Sets research fields and stamps the row. */
export function update(row: ProgressRow, fields: Partial<ProgressRow>, now = new Date()) {
	Object.assign(row, fields, { updated_at: now.toISOString() });
}

export function vendorConfig(row: ProgressRow): Record<string, unknown> | undefined {
	if (!row.vendor_config) return undefined;
	const parsed: unknown = JSON.parse(row.vendor_config);
	return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : undefined;
}

/** Picks rows by course_id (or slug); with none given, every row in `statuses`. */
export function selectRows(rows: ProgressRow[], ids: string[], statuses: Status[]): ProgressRow[] {
	if (ids.length === 0) return rows.filter((r) => statuses.includes(r.status as Status));
	const wanted = new Set(ids);
	const picked = rows.filter((r) => wanted.has(r.course_id) || (r.slug && wanted.has(r.slug)));
	const unknown = ids.filter((id) => !picked.some((r) => r.course_id === id || r.slug === id));
	if (unknown.length) throw new Error(`Not in the progress file: ${unknown.join(", ")}`);
	return picked;
}
