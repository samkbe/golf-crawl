import { readFileSync } from "node:fs";
import { seedTargets } from "@golf-crawl/db";
import { parseCsv } from "./csv";
import { detectBooking } from "./detect";
import { displayName, texasTimezone, uniqueSlug } from "./names";
import { emptyRow, SOURCE_COLUMNS, update, type ProgressRow } from "./progress";

/** course_type values that are never listed on the site. */
const NOT_PUBLIC = new Set(["private_or_semi_private", "private", "military"]);

/**
 * Merges the source list into the progress rows, matched by source_id. Source columns are
 * refreshed; research columns are set only for new rows, so re-importing never loses work.
 */
export function importSource(sourceCsv: string, existing: ProgressRow[], now = new Date()): ProgressRow[] {
	const bySource = new Map(existing.map((r) => [r.source_id, r]));
	const seeded = new Map(
		seedTargets.flatMap((t) => t.courses.flatMap((c) => (c.sourceId ? [[c.sourceId, c.slug] as const] : [])))
	);
	const taken = new Set([...existing.map((r) => r.slug).filter(Boolean), ...seeded.values()]);
	const out: ProgressRow[] = [];

	for (const src of parseCsv(sourceCsv)) {
		const sourceId = src.source_id || src.course_id;
		if (!sourceId) continue;
		const prev = bySource.get(sourceId);
		const row = prev ?? emptyRow();
		for (const col of SOURCE_COLUMNS) {
			const value = col === "lng" ? (src.lng ?? src.lon) : col === "source_id" ? sourceId : src[col];
			if (value !== undefined) row[col] = value;
		}
		if (!prev) {
			row.timezone = texasTimezone(row.county);
			const slug = seeded.get(sourceId);
			if (slug) {
				update(row, { status: "live", slug, display_name: displayName(row.name), note: "already on the site" }, now);
			} else if (NOT_PUBLIC.has(src.course_type ?? "")) {
				update(row, { status: "skipped", note: `listed as ${src.course_type} (${src.type_confidence || "unconfirmed"})` }, now);
			} else {
				const name = displayName(row.name);
				update(row, { status: "todo", display_name: name, slug: uniqueSlug(name, row.city, taken) }, now);
				const link = src.tee_time_url && detectBooking(src.tee_time_url);
				if (link) {
					update(
						row,
						{
							status: link.supported && link.missing.length === 0 ? "found" : link.supported ? "needs_research" : "unsupported",
							vendor: link.vendor,
							vendor_config: JSON.stringify(link.config),
							booking_url: link.bookingUrl,
							note: link.missing.length ? `from the list's tee_time_url; missing ${link.missing.join(", ")}` : "from the list's tee_time_url",
						},
						now
					);
				}
			}
		}
		out.push(row);
	}

	// Rows no longer in the source are kept (they may be in the database), at the end.
	const seen = new Set(out.map((r) => r.source_id));
	return [...out, ...existing.filter((r) => !seen.has(r.source_id))];
}

export function importSourceFile(path: string, existing: ProgressRow[]) {
	return importSource(readFileSync(path, "utf8"), existing);
}
