// Where things are on the map: the shape of a listed course, and the city presets.
//
// This file is safe to use in the browser (it has no scraper code), so the
// map UI and the server can both read from it.
//
// The courses themselves live in the database (courses table, seeded from
// packages/db/src/seed-data.ts) and reach the page through app/lib/catalog.ts.
// To add a new state: add an entry to STATES below with its city presets.

export type StateCode = "TX";

export type CourseLocation = {
	key: string; // the course's slug in the database
	title: string;
	city: string;
	state: StateCode;
	lat: number;
	lng: number;
};

// A quick-pick city button ("Austin", "San Antonio", ...).
export type Region = {
	slug: string; // used in the URL: ?near=austin
	label: string;
	state: StateCode;
	lat: number;
	lng: number;
	radiusMiles: number; // default search radius when this city is picked
};

export type StateInfo = {
	code: StateCode;
	name: string;
	regions: Region[];
};

export const STATES: Record<StateCode, StateInfo> = {
	TX: {
		code: "TX",
		name: "Texas",
		regions: [
			{ slug: "austin", label: "Austin", state: "TX", lat: 30.2672, lng: -97.7431, radiusMiles: 35 },
			{ slug: "san-antonio", label: "San Antonio", state: "TX", lat: 29.4241, lng: -98.4936, radiusMiles: 30 },
			{ slug: "dallas", label: "Dallas", state: "TX", lat: 32.7767, lng: -96.797, radiusMiles: 30 },
			{ slug: "fort-worth", label: "Fort Worth", state: "TX", lat: 32.7555, lng: -97.3308, radiusMiles: 25 },
			{ slug: "houston", label: "Houston", state: "TX", lat: 29.7604, lng: -95.3698, radiusMiles: 35 },
		],
	},
};

export const DEFAULT_STATE: StateCode = "TX";
export const DEFAULT_REGION_SLUG = "austin";

export const ALL_REGIONS: Region[] = Object.values(STATES).flatMap((s) => s.regions);

export function findRegion(slug: string | undefined | null): Region | undefined {
	if (!slug) return undefined;
	return ALL_REGIONS.find((r) => r.slug === slug.toLowerCase());
}

export const MIN_RADIUS_MILES = 5;
export const MAX_RADIUS_MILES = 100;
