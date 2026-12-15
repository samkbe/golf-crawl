// The states and cities the map knows about.
//
// To launch a new state later: add an entry to STATES below with its cities,
// then add that state's courses (with coordinates) to app/data/courseLocations.ts.
// Nothing else in the UI needs to change.

export type City = {
	/** Short name used in the URL, e.g. ?city=san-antonio */
	slug: string;
	name: string;
	lat: number;
	lng: number;
	/** How far out (in miles) to search when this city's button is tapped */
	defaultRadius: number;
};

export type StateRegion = {
	/** Two-letter code, e.g. "TX" */
	code: string;
	name: string;
	cities: City[];
};

export const STATES: StateRegion[] = [
	{
		code: "TX",
		name: "Texas",
		cities: [
			{ slug: "austin", name: "Austin", lat: 30.2672, lng: -97.7431, defaultRadius: 35 },
			{ slug: "san-antonio", name: "San Antonio", lat: 29.4241, lng: -98.4936, defaultRadius: 30 },
			{ slug: "houston", name: "Houston", lat: 29.7604, lng: -95.3698, defaultRadius: 35 },
			{ slug: "dallas", name: "Dallas", lat: 32.7767, lng: -96.797, defaultRadius: 30 },
			{ slug: "fort-worth", name: "Fort Worth", lat: 32.7555, lng: -97.3308, defaultRadius: 30 },
		],
	},
];

/** Every city from every state in one flat list. */
export const ALL_CITIES: (City & { state: string })[] = STATES.flatMap((s) =>
	s.cities.map((c) => ({ ...c, state: s.code }))
);

/** The city used when someone opens the site with no URL params. */
export const DEFAULT_CITY_SLUG = "austin";

export function findCity(slug: string | null | undefined) {
	if (!slug) return undefined;
	return ALL_CITIES.find((c) => c.slug === slug.toLowerCase());
}

/** Smallest and largest radius (miles) a search can use. */
export const MIN_RADIUS = 5;
export const MAX_RADIUS = 100;
