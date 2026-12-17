// Where things are on the map.
//
// This file is safe to use in the browser (it has no scraper code), so the
// map UI and the server can both read from it.
//
// To add a new course: add its scraper in app/courses.ts as usual, then add a
// matching entry here with the SAME `key` and its latitude/longitude.
// To add a new state: add an entry to STATES below with its city presets.

export type StateCode = "TX";

export type CourseLocation = {
	key: string; // must match the key in app/courses.ts
	title: string;
	city: string;
	state: StateCode;
	lat: number;
	lng: number;
};

// Coordinates are approximate (to roughly the clubhouse / course).
// Right-click a spot in Google Maps to copy exact numbers if one looks off.
export const COURSE_LOCATIONS: CourseLocation[] = [
	{ key: "crystalFalls", title: "Crystal Falls", city: "Leander", state: "TX", lat: 30.6143, lng: -97.8727 },
	{ key: "shadowGlen", title: "Shadow Glen", city: "Manor", state: "TX", lat: 30.3566, lng: -97.5358 },
	{ key: "harveyPenick", title: "Harvey Penick", city: "Austin", state: "TX", lat: 30.2905, lng: -97.6636 },
	{ key: "falconhead", title: "Falconhead", city: "Bee Cave", state: "TX", lat: 30.3207, lng: -97.9477 },
	{ key: "averyRanch", title: "Avery Ranch", city: "Austin", state: "TX", lat: 30.4986, lng: -97.7755 },
	{ key: "teravista", title: "Teravista", city: "Round Rock", state: "TX", lat: 30.5574, lng: -97.6377 },
	{ key: "lions", title: "Lions", city: "Austin", state: "TX", lat: 30.2857, lng: -97.7773 },
	{ key: "morrisWilliams", title: "Morris Williams", city: "Austin", state: "TX", lat: 30.2925, lng: -97.6912 },
	{ key: "royKizer", title: "Roy Kizer", city: "Austin", state: "TX", lat: 30.1795, lng: -97.7253 },
	{ key: "jimmyClay", title: "Jimmy Clay", city: "Austin", state: "TX", lat: 30.1863, lng: -97.7300 },
	{ key: "riverside", title: "Riverside", city: "Austin", state: "TX", lat: 30.2392, lng: -97.7112 },
	{ key: "colovista", title: "Colovista", city: "Bastrop", state: "TX", lat: 30.1078, lng: -97.2628 },
	{ key: "starRanch", title: "Star Ranch", city: "Hutto", state: "TX", lat: 30.5164, lng: -97.5806 },
	{ key: "doubleJRanch", title: "Double J Ranch", city: "Wimberley", state: "TX", lat: 29.9814, lng: -98.0612 },
	{ key: "kissingTree", title: "Kissing Tree", city: "San Marcos", state: "TX", lat: 29.9178, lng: -97.9538 },
	{ key: "forestCreek", title: "Forest Creek", city: "Round Rock", state: "TX", lat: 30.5248, lng: -97.6362 },
	{ key: "greyRock", title: "Grey Rock", city: "Austin", state: "TX", lat: 30.1719, lng: -97.8636 },
	{ key: "lostPines", title: "Lost Pines", city: "Bastrop", state: "TX", lat: 30.1137, lng: -97.3090 },
	{ key: "plumCreek", title: "Plum Creek", city: "Kyle", state: "TX", lat: 29.9884, lng: -97.8940 },
];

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
