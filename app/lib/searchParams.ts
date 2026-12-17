// Turns the page URL into a search, and a search back into a URL.
//
// Supported URL params (all optional):
//   near=austin             Start on a preset city (see STATES in app/data/locations.ts)
//   lat=30.27&lng=-97.74    Start on an exact map point (wins over `near`)
//   radius=25               Search radius in miles (5 to 100)
//   date=2026-12-20         Date to search. Also accepts "today" or "tomorrow".
//                           When a date is in the URL, the search runs right away.
//   exclude=lions,riverside Course keys to leave out even if they're inside the circle
//
// Examples:
//   /?near=austin                         Austin preset, user picks a date
//   /?near=austin&date=tomorrow           Austin preset, searches tomorrow immediately
//   /?lat=30.5&lng=-97.7&radius=15        15 miles around Round Rock

import {
	DEFAULT_REGION_SLUG,
	MAX_RADIUS_MILES,
	MIN_RADIUS_MILES,
	findRegion,
} from "@/app/data/locations";
import type { LatLng } from "@/app/lib/geo";

export type SearchState = {
	regionSlug: string | null; // set when the circle is on a preset city
	center: LatLng;
	radiusMiles: number;
	date: string | null; // "YYYY-MM-DD", "today", "tomorrow", or null
	excludedKeys: string[];
};

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
	return Array.isArray(value) ? value[0] : value;
}

function clamp(n: number, min: number, max: number) {
	return Math.min(max, Math.max(min, n));
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseSearchParams(params: RawParams): SearchState {
	const fallback = findRegion(DEFAULT_REGION_SLUG)!;
	const region = findRegion(first(params.near)) ?? fallback;

	const lat = Number(first(params.lat));
	const lng = Number(first(params.lng));
	const hasPoint =
		first(params.lat) !== undefined &&
		first(params.lng) !== undefined &&
		Number.isFinite(lat) &&
		Number.isFinite(lng) &&
		Math.abs(lat) <= 90 &&
		Math.abs(lng) <= 180;

	const radiusRaw = Number(first(params.radius));
	const radiusMiles = Number.isFinite(radiusRaw) && radiusRaw > 0
		? clamp(Math.round(radiusRaw), MIN_RADIUS_MILES, MAX_RADIUS_MILES)
		: region.radiusMiles;

	const dateRaw = first(params.date)?.toLowerCase();
	const date =
		dateRaw && (dateRaw === "today" || dateRaw === "tomorrow" || DATE_RE.test(dateRaw))
			? dateRaw
			: null;

	const excludedKeys = (first(params.exclude) ?? "")
		.split(",")
		.map((k) => k.trim())
		.filter(Boolean);

	return {
		regionSlug: hasPoint ? null : region.slug,
		center: hasPoint ? { lat, lng } : { lat: region.lat, lng: region.lng },
		radiusMiles,
		date,
		excludedKeys,
	};
}

export function buildSearchQuery(state: SearchState): string {
	const params = new URLSearchParams();
	if (state.regionSlug) {
		params.set("near", state.regionSlug);
	} else {
		params.set("lat", state.center.lat.toFixed(4));
		params.set("lng", state.center.lng.toFixed(4));
	}
	params.set("radius", String(Math.round(state.radiusMiles)));
	if (state.date) params.set("date", state.date);
	if (state.excludedKeys.length > 0) params.set("exclude", state.excludedKeys.join(","));
	// Keep commas readable in the address bar
	return params.toString().replace(/%2C/g, ",");
}
