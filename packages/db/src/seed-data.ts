import type { Vendor } from "@golf-crawl/core";

export interface SeedCourse {
	slug: string;
	name: string;
	city: string;
	state: string;
	lat: number;
	lng: number;
	vendorCourseKey?: string;
	/** Initial status (default active). Only applied on insert, like the target's status. */
	status?: "pending" | "active";
}

export interface SeedTarget {
	/** A vendor without a worker adapter (Club Prophet, GolfWithAccess) must be paused. */
	vendor: Vendor;
	config: Record<string, unknown>;
	timezone: string;
	/** Browser and proxy vendors cost more per scrape, so they refresh less often. */
	refreshProfile?: "standard" | "expensive";
	/**
	 * Initial status (default active). Paused targets are never scheduled, so the app keeps
	 * scraping those courses live. Only applied on insert: re-seeding never un-pauses or
	 * pauses a target someone changed by hand.
	 */
	status?: "active" | "paused";
	courses: SeedCourse[];
}

const CENTRAL = "America/Chicago";

/**
 * Current courses: the site's course list comes from here (via the courses table). Slugs
 * are the keys the UI, URLs and app/courses.ts (live scrapers) use.
 *
 * Only the cheap HTTP vendors (ForeUp, TeeItUp, GolfBack) are active. EzLinks and
 * ChronoGolf have adapters but are paused: they sit behind Cloudflare and a paid proxy,
 * so for now they are scraped only when someone searches, by the existing Next code.
 * Golf ATX starts paused too, until its proxy usage is approved; activate it by hand.
 * Club Prophet and GolfWithAccess have no worker adapter yet: their targets are paused and
 * the app scrapes them live. Coordinates are approximate (to the clubhouse).
 */
export const seedTargets: SeedTarget[] = [
	{
		vendor: "foreup",
		config: { facilityId: "21469", scheduleId: "7880" },
		timezone: CENTRAL,
		courses: [{ slug: "riverside", name: "Riverside", city: "Austin", state: "TX", lat: 30.2392, lng: -97.7112 }],
	},
	{
		vendor: "foreup",
		config: { facilityId: "20676", scheduleId: "5414", bookingClass: "6283" },
		timezone: CENTRAL,
		courses: [{ slug: "colovista", name: "Colovista", city: "Bastrop", state: "TX", lat: 30.1078, lng: -97.2628 }],
	},
	{
		vendor: "teeitup",
		config: { alias: "crystal-falls-golf-club-2", facilityId: "5741" },
		timezone: CENTRAL,
		courses: [{ slug: "crystalFalls", name: "Crystal Falls", city: "Leander", state: "TX", lat: 30.6143, lng: -97.8727 }],
	},
	{
		vendor: "teeitup",
		config: { alias: "shadowglen-golf-club", facilityId: "591" },
		timezone: CENTRAL,
		courses: [{ slug: "shadowGlen", name: "Shadowglen", city: "Manor", state: "TX", lat: 30.3566, lng: -97.5358 }],
	},
	{
		vendor: "teeitup",
		config: { alias: "harvey-penick-golf-campus", facilityId: "1020", domain: "teeitup.golf" },
		timezone: CENTRAL,
		courses: [{ slug: "harveyPenick", name: "Harvey Penick", city: "Austin", state: "TX", lat: 30.2905, lng: -97.6636 }],
	},
	{
		vendor: "golfback",
		config: { courseId: "7a0c7c4d-0282-4524-b863-feab909fec10" },
		timezone: CENTRAL,
		courses: [{ slug: "falconhead", name: "Falconhead", city: "Bee Cave", state: "TX", lat: 30.3207, lng: -97.9477 }],
	},
	{
		vendor: "golfback",
		config: { courseId: "f06840ec-1229-4d06-b1d9-435573939990" },
		timezone: CENTRAL,
		courses: [{ slug: "averyRanch", name: "Avery Ranch", city: "Austin", state: "TX", lat: 30.4986, lng: -97.7755 }],
	},
	{
		vendor: "golfback",
		config: { courseId: "609b3b52-0b5f-4cd5-a68b-9fdfcb7c6676" },
		timezone: CENTRAL,
		courses: [{ slug: "teravista", name: "Teravista", city: "Round Rock", state: "TX", lat: 30.5574, lng: -97.6377 }],
	},
	{
		vendor: "ezlinks",
		config: { facilityUrl: "https://starranchgolf.ezlinksgolf.com", facilityId: 1682 },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [{ slug: "starRanch", name: "Star Ranch", city: "Hutto", state: "TX", lat: 30.5164, lng: -97.5806 }],
	},
	{
		vendor: "ezlinks",
		config: { facilityUrl: "https://greyrockpp.ezlinksgolf.com", facilityId: 5193 },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [{ slug: "greyRock", name: "Grey Rock", city: "Austin", state: "TX", lat: 30.1719, lng: -97.8636 }],
	},
	{
		vendor: "ezlinks",
		config: { facilityUrl: "https://lostpines.ezlinksgolf.com", facilityId: 4704 },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [{ slug: "lostPines", name: "Lost Pines", city: "Bastrop", state: "TX", lat: 30.1137, lng: -97.309 }],
	},
	{
		vendor: "chronogolf",
		config: { clubId: "13600", courseId: "15579", affiliationTypeId: "139028" },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [{ slug: "forestCreek", name: "Forest Creek", city: "Round Rock", state: "TX", lat: 30.5248, lng: -97.6362 }],
	},
	{
		vendor: "golfatx",
		config: { site: "txaustinweb" },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [
			{ slug: "lions", name: "Lions", city: "Austin", state: "TX", vendorCourseKey: "lions", lat: 30.2857, lng: -97.7773 },
			{ slug: "jimmyClay", name: "Jimmy Clay", city: "Austin", state: "TX", vendorCourseKey: "jimmyClay", lat: 30.1863, lng: -97.73 },
			{ slug: "royKizer", name: "Roy Kizer", city: "Austin", state: "TX", vendorCourseKey: "royKizer", lat: 30.1795, lng: -97.7253 },
			{ slug: "morrisWilliams", name: "Morris Williams", city: "Austin", state: "TX", vendorCourseKey: "morrisWilliams", lat: 30.2925, lng: -97.6912 },
		],
	},
	{
		vendor: "clubprophet",
		config: { site: "doublejranch.cps.golf" },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [{ slug: "doubleJRanch", name: "Double J Ranch", city: "Wimberley", state: "TX", lat: 29.9814, lng: -98.0612 }],
	},
	{
		vendor: "clubprophet",
		config: { site: "foresightplumcreek.cps.golf" },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [{ slug: "plumCreek", name: "Plum Creek", city: "Kyle", state: "TX", lat: 29.9884, lng: -97.894 }],
	},
	{
		vendor: "golfwithaccess",
		config: { course: "kissing-tree-golf-club" },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [{ slug: "kissingTree", name: "Kissing Tree", city: "San Marcos", state: "TX", lat: 29.9178, lng: -97.9538 }],
	},
];
