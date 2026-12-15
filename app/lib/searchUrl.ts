// Turns the web address (URL) into a search, and a search back into a URL.
//
// Every search on the page can be written as a link, so links can be shared or
// bookmarked, and other domains (like atxteetimes.org) can redirect to a preset search.
//
// Supported URL params (all optional):
//   city    A city slug from app/data/regions.ts, e.g. "austin" or "san-antonio".
//           Centers the map on that city and uses its default radius.
//   lat,lng A custom map center. Wins over `city` when both are given.
//   radius  Search radius in miles (5 to 100).
//   date    "YYYY-MM-DD", "today" or "tomorrow". If a date is in the link,
//           the search runs as soon as the page opens.
//   skip    Comma-separated course keys to leave out even though they're inside the circle.
//
// Examples:
//   /?city=austin                    Austin preset, user picks a date
//   /?city=austin&date=today         Austin preset, searches today right away
//   /?city=austin&radius=15          Only courses within 15 miles of downtown Austin
//   /?lat=30.5&lng=-97.7&radius=20   Custom spot (e.g. after dragging the map pin)

import { addDays, format, isValid, parse, startOfDay } from "date-fns";
import { DEFAULT_CITY_SLUG, MAX_RADIUS, MIN_RADIUS, findCity } from "@/app/data/regions";
import type { LatLng } from "@/app/lib/geo";

export type SearchState = {
	/** The city button that's selected, or null if the user moved the map pin somewhere custom. */
	citySlug: string | null;
	center: LatLng;
	radius: number;
	/** Exactly what was in the URL: "YYYY-MM-DD", "today", "tomorrow", or null. */
	date: string | null;
	/** Course keys the user turned off. */
	skip: string[];
};

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
	return Array.isArray(value) ? value[0] : value;
}

function toNumber(value: string | undefined): number | undefined {
	if (value === undefined || value.trim() === "") return undefined;
	const n = Number(value);
	return Number.isFinite(n) ? n : undefined;
}

export function clampRadius(miles: number): number {
	return Math.round(Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, miles)));
}

/** Reads the URL params and returns a complete, valid search (falling back to defaults). */
export function parseSearchParams(params: RawParams): SearchState {
	const city = findCity(first(params.city));
	const lat = toNumber(first(params.lat));
	const lng = toNumber(first(params.lng));
	const hasCustomCenter =
		lat !== undefined && lng !== undefined && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

	// No city and no custom center? Use the default city.
	const baseCity = city ?? (hasCustomCenter ? undefined : findCity(DEFAULT_CITY_SLUG)!);

	const center = hasCustomCenter ? { lat: lat!, lng: lng! } : { lat: baseCity!.lat, lng: baseCity!.lng };
	const radiusParam = toNumber(first(params.radius));
	const radius = clampRadius(radiusParam ?? baseCity?.defaultRadius ?? 25);

	const rawDate = first(params.date)?.toLowerCase();
	const date = rawDate && /^(today|tomorrow|\d{4}-\d{2}-\d{2})$/.test(rawDate) ? rawDate : null;

	const skip = (first(params.skip) ?? "")
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);

	return {
		citySlug: hasCustomCenter ? null : (baseCity?.slug ?? null),
		center,
		radius,
		date,
		skip,
	};
}

/**
 * Turns the URL's date ("today", "tomorrow", "2026-12-20") into a real date in the
 * visitor's own time zone. Returns null for missing, invalid or past dates.
 */
export function resolveDate(raw: string | null, now: Date = new Date()): Date | null {
	if (!raw) return null;
	const today = startOfDay(now);
	if (raw === "today") return today;
	if (raw === "tomorrow") return addDays(today, 1);
	const parsed = parse(raw, "yyyy-MM-dd", today);
	if (!isValid(parsed) || parsed < today) return null;
	return parsed;
}

/** Builds the query string (the part after "?") for a search. Leaves out anything that's a default. */
export function toQueryString(state: {
	citySlug: string | null;
	center: LatLng;
	radius: number;
	date: Date | null;
	skip: string[];
}): string {
	const params = new URLSearchParams();
	const city = findCity(state.citySlug);

	if (city) {
		params.set("city", city.slug);
		if (state.radius !== city.defaultRadius) params.set("radius", String(state.radius));
	} else {
		params.set("lat", state.center.lat.toFixed(4));
		params.set("lng", state.center.lng.toFixed(4));
		params.set("radius", String(state.radius));
	}
	if (state.date) params.set("date", format(state.date, "yyyy-MM-dd"));
	if (state.skip.length > 0) params.set("skip", state.skip.join(","));

	// URLSearchParams encodes commas as %2C; keep them readable.
	return params.toString().replace(/%2C/g, ",");
}
