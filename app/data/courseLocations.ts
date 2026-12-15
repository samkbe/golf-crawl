// Where each course is on the map.
//
// The `key` must match the key used in app/courses.ts (the list of scrapers).
// Coordinates were looked up by hand and are accurate to roughly a mile, which is
// plenty for "is this course inside my search circle?". Fix any that look off on
// the map by right-clicking the course in Google Maps and copying the numbers.

export type CourseLocation = {
	key: string;
	title: string;
	/** Nearest town, shown under the course name */
	town: string;
	/** Two-letter state code, matches a code in app/data/regions.ts */
	state: string;
	lat: number;
	lng: number;
};

export const COURSE_LOCATIONS: CourseLocation[] = [
	// Austin (city-run "Golf ATX" courses)
	{ key: "lions", title: "Lions", town: "Austin", state: "TX", lat: 30.2878, lng: -97.7838 },
	{ key: "morrisWilliams", title: "Morris Williams", town: "Austin", state: "TX", lat: 30.3016, lng: -97.6905 },
	{ key: "royKizer", title: "Roy Kizer", town: "Austin", state: "TX", lat: 30.1849, lng: -97.7369 },
	{ key: "jimmyClay", title: "Jimmy Clay", town: "Austin", state: "TX", lat: 30.1907, lng: -97.7285 },

	// Austin
	{ key: "harveyPenick", title: "Harvey Penick", town: "Austin", state: "TX", lat: 30.2839, lng: -97.6669 },
	{ key: "riverside", title: "Riverside", town: "Austin", state: "TX", lat: 30.2347, lng: -97.7065 },
	{ key: "averyRanch", title: "Avery Ranch", town: "Austin", state: "TX", lat: 30.4985, lng: -97.7638 },
	{ key: "falconhead", title: "Falconhead", town: "Bee Cave", state: "TX", lat: 30.3117, lng: -97.9367 },
	{ key: "greyRock", title: "Grey Rock", town: "Austin", state: "TX", lat: 30.1859, lng: -97.89 },

	// North (Round Rock, Leander, Hutto)
	{ key: "crystalFalls", title: "Crystal Falls", town: "Leander", state: "TX", lat: 30.5946, lng: -97.8656 },
	{ key: "teravista", title: "Teravista", town: "Round Rock", state: "TX", lat: 30.573, lng: -97.6345 },
	{ key: "forestCreek", title: "Forest Creek", town: "Round Rock", state: "TX", lat: 30.529, lng: -97.642 },
	{ key: "starRanch", title: "Star Ranch", town: "Hutto", state: "TX", lat: 30.498, lng: -97.5884 },

	// East (Manor, Bastrop)
	{ key: "shadowGlen", title: "Shadowglen", town: "Manor", state: "TX", lat: 30.3524, lng: -97.5323 },
	{ key: "colovista", title: "Colovista", town: "Bastrop", state: "TX", lat: 30.118, lng: -97.372 },
	{ key: "lostPines", title: "Lost Pines", town: "Bastrop", state: "TX", lat: 30.11, lng: -97.287 },

	// South (Kyle, San Marcos, Wimberley)
	{ key: "plumCreek", title: "Plum Creek", town: "Kyle", state: "TX", lat: 29.9946, lng: -97.878 },
	{ key: "kissingTree", title: "Kissing Tree", town: "San Marcos", state: "TX", lat: 29.847, lng: -97.9786 },
	{ key: "doubleJRanch", title: "Double J Ranch", town: "Wimberley", state: "TX", lat: 29.93, lng: -98.02 },
];
