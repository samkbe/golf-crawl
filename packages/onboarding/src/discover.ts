import type { Browser } from "puppeteer";
import type { BrowseResult } from "./browse";
import type { Detection } from "./detect";
import type { Place } from "./places";
import { update, type ProgressRow } from "./progress";

export interface Discovery {
	place?: Place;
	/** The website that was browsed: Google's, else the list's. */
	website?: string;
	browse?: BrowseResult;
	/** The best detection after vendor lookups. */
	best?: Detection;
	others: Detection[];
	lookupNotes: string[];
	/** Google's best match has a different name: possibly closed, renamed, or a neighbor. */
	mismatch?: boolean;
}

/** What's already claimed, to catch duplicates: place IDs and booking configs, by owner. */
export interface Claims {
	places: Map<string, string>;
	bookings: Map<string, string>;
}
/** Key order doesn't matter: {alias, facilityId} and {facilityId, alias} are the same booking. */
export const bookingKey = (vendor: string, config: unknown) =>
	`${vendor}|${JSON.stringify(config, (_k, v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v))}`;

export interface DiscoverDeps {
	findPlace: (row: ProgressRow) => Promise<{ place?: Place }>;
	browse: (website: string) => Promise<BrowseResult>;
	complete: (d: Detection) => Promise<{ detection: Detection; note?: string }>;
}

const GENERIC = new Set(["golf", "club", "course", "courses", "the", "country", "cc", "gc", "and", "at", "of", "links", "municipal", "resort", "clubs", "texas", "tx", "a"]);
const nameWords = (name: string) =>
	new Set(
		name
			.toLowerCase()
			.replace(/['’]/g, "")
			.split(/[^a-z0-9]+/)
			.filter((w) => w && !GENERIC.has(w))
	);

/** Google's match must share a distinctive word with the listed name, or it's probably a neighbor. */
export function sameCourse(listed: string, google: string): boolean {
	const a = nameWords(listed);
	return [...nameWords(google)].some((w) => a.has(w));
}

/** Google → website → click through → identify. Pure orchestration; I/O is injected. */
export async function discover(row: ProgressRow, deps: DiscoverDeps): Promise<Discovery> {
	const { place } = await deps.findPlace(row);
	const out: Discovery = { place, others: [], lookupNotes: [] };
	if (place?.status === "CLOSED_PERMANENTLY") return out;
	if (place && !sameCourse(row.name, place.name)) {
		out.mismatch = true;
		return out; // Don't research the neighbor; its booking would be filed under this course.
	}

	out.website = place?.website || row.website || undefined;
	if (!out.website) return out;
	out.browse = await deps.browse(out.website);

	const completed: Detection[] = [];
	for (const d of out.browse.detections) {
		const { detection, note } = await deps.complete(d);
		if (note) out.lookupNotes.push(note);
		completed.push(note?.includes("has no alias") ? { ...detection, missing: [...detection.missing, "alias"] } : detection);
	}
	const score = (d: Detection) => (d.supported ? (d.missing.length === 0 ? 0 : 1) : d.vendor === "golfnow" ? 3 : 2);
	const ranked = completed.sort((a, b) => score(a) - score(b));
	out.best = ranked[0];
	out.others = ranked.slice(1);
	return out;
}

/** Writes a discovery into the row. Only the place ID and our findings are kept, not Google's data. */
export function applyDiscovery(row: ProgressRow, d: Discovery, claims?: Claims, now = new Date()): string {
	const where = d.place ? `Google: ${d.place.name}${d.place.isGolfCourse ? "" : " (not tagged golf course)"}` : "Google: no match";

	if (d.mismatch) {
		update(row, { status: "needs_research", note: `discover: Google's nearest match is "${d.place?.name}", not this course (closed or renamed?)` }, now);
		return row.status;
	}
	const fields: Partial<ProgressRow> = { place_id: d.place?.id ?? row.place_id };
	const placeOwner = d.place && claims?.places.get(d.place.id);
	if (placeOwner && placeOwner !== row.course_id) {
		update(row, { ...fields, status: "skipped", note: `discover: same Google place as ${placeOwner} (duplicate listing)` }, now);
		return row.status;
	}
	if (d.place?.status === "CLOSED_PERMANENTLY") {
		update(row, { ...fields, status: "skipped", note: `discover: Google lists ${d.place.name} as permanently closed` }, now);
		return row.status;
	}
	if (d.place) claims?.places.set(d.place.id, row.course_id);
	if (!d.website) {
		update(row, { ...fields, note: `discover: ${where}; no website` }, now);
		return row.status;
	}
	if (!d.best) {
		const why = d.browse?.error ? `site failed (${d.browse.error.slice(0, 80)})` : `no booking system found on ${d.browse?.visited.length ?? 0} page(s)`;
		update(row, { ...fields, note: `discover: ${where}; ${why}` }, now);
		return row.status;
	}

	const b = d.best;
	const bookingOwner = b.missing.length === 0 ? claims?.bookings.get(bookingKey(b.vendor, b.config)) : undefined;
	if (bookingOwner && bookingOwner !== row.course_id && bookingOwner !== row.slug) {
		update(row, { ...fields, status: "needs_research", vendor: b.vendor, vendor_config: JSON.stringify(b.config), note: `discover: ${where}; same booking as ${bookingOwner} (duplicate, or a shared tee sheet)` }, now);
		return row.status;
	}
	if (b.missing.length === 0) claims?.bookings.set(bookingKey(b.vendor, b.config), row.course_id);
	const status = b.supported ? (b.missing.length === 0 ? "found" : "needs_research") : b.vendor === "golfnow" ? "needs_research" : "unsupported";
	const extra = [
		b.missing.length ? `missing ${b.missing.join(", ")}` : "",
		d.others.length ? `also saw ${d.others.map((o) => o.vendor).join(", ")}` : "",
		...d.lookupNotes,
	].filter(Boolean);
	update(
		row,
		{
			...fields,
			status,
			vendor: b.vendor,
			vendor_config: JSON.stringify(b.config),
			booking_url: b.bookingUrl,
			note: `discover: ${where}${extra.length ? `; ${extra.join("; ")}` : ""}`,
		},
		now
	);
	return status;
}

export type { Browser };
