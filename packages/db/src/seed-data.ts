import type { SupportedVendor } from "@golf-crawl/core";

export interface SeedTarget {
	vendor: SupportedVendor;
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
	courses: Array<{ slug: string; name: string; city: string; state: string; vendorCourseKey?: string }>;
}

const CENTRAL = "America/Chicago";

/**
 * Current courses. Slugs match the keys in app/courses.ts so the UI can switch over
 * without changing course selection.
 *
 * Only the cheap HTTP vendors (ForeUp, TeeItUp, GolfBack) are active. EzLinks and
 * ChronoGolf have adapters but are paused: they sit behind Cloudflare and a paid proxy,
 * so for now they are scraped only when someone searches, by the existing Next code.
 * Golf ATX starts paused too, until its proxy usage is approved; activate it by hand.
 * Club Prophet and GolfWithAccess aren't in the database at all yet.
 * lat/lng are filled in by the onboarding tool.
 */
export const seedTargets: SeedTarget[] = [
	{
		vendor: "foreup",
		config: { facilityId: "21469", scheduleId: "7880" },
		timezone: CENTRAL,
		courses: [{ slug: "riverside", name: "Riverside", city: "Austin", state: "TX" }],
	},
	{
		vendor: "foreup",
		config: { facilityId: "20676", scheduleId: "5414", bookingClass: "6283" },
		timezone: CENTRAL,
		courses: [{ slug: "colovista", name: "Colovista", city: "Bastrop", state: "TX" }],
	},
	{
		vendor: "teeitup",
		config: { alias: "crystal-falls-golf-club-2", facilityId: "5741" },
		timezone: CENTRAL,
		courses: [{ slug: "crystalFalls", name: "Crystal Falls", city: "Leander", state: "TX" }],
	},
	{
		vendor: "teeitup",
		config: { alias: "shadowglen-golf-club", facilityId: "591" },
		timezone: CENTRAL,
		courses: [{ slug: "shadowGlen", name: "Shadowglen", city: "Manor", state: "TX" }],
	},
	{
		vendor: "teeitup",
		config: { alias: "harvey-penick-golf-campus", facilityId: "1020", domain: "teeitup.golf" },
		timezone: CENTRAL,
		courses: [{ slug: "harveyPenick", name: "Harvey Penick", city: "Austin", state: "TX" }],
	},
	{
		vendor: "golfback",
		config: { courseId: "7a0c7c4d-0282-4524-b863-feab909fec10" },
		timezone: CENTRAL,
		courses: [{ slug: "falconhead", name: "Falconhead", city: "Austin", state: "TX" }],
	},
	{
		vendor: "golfback",
		config: { courseId: "f06840ec-1229-4d06-b1d9-435573939990" },
		timezone: CENTRAL,
		courses: [{ slug: "averyRanch", name: "Avery Ranch", city: "Austin", state: "TX" }],
	},
	{
		vendor: "golfback",
		config: { courseId: "609b3b52-0b5f-4cd5-a68b-9fdfcb7c6676" },
		timezone: CENTRAL,
		courses: [{ slug: "teravista", name: "Teravista", city: "Round Rock", state: "TX" }],
	},
	{
		vendor: "ezlinks",
		config: { facilityUrl: "https://starranchgolf.ezlinksgolf.com", facilityId: 1682 },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [{ slug: "starRanch", name: "Star Ranch", city: "Hutto", state: "TX" }],
	},
	{
		vendor: "ezlinks",
		config: { facilityUrl: "https://greyrockpp.ezlinksgolf.com", facilityId: 5193 },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [{ slug: "greyRock", name: "Grey Rock", city: "Austin", state: "TX" }],
	},
	{
		vendor: "ezlinks",
		config: { facilityUrl: "https://lostpines.ezlinksgolf.com", facilityId: 4704 },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [{ slug: "lostPines", name: "Lost Pines", city: "Bastrop", state: "TX" }],
	},
	{
		vendor: "chronogolf",
		config: { clubId: "13600", courseId: "15579", affiliationTypeId: "139028" },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [{ slug: "forestCreek", name: "Forest Creek", city: "Round Rock", state: "TX" }],
	},
	{
		vendor: "golfatx",
		config: { site: "txaustinweb" },
		timezone: CENTRAL,
		refreshProfile: "expensive",
		status: "paused",
		courses: [
			{ slug: "lions", name: "Lions", city: "Austin", state: "TX", vendorCourseKey: "lions" },
			{ slug: "jimmyClay", name: "Jimmy Clay", city: "Austin", state: "TX", vendorCourseKey: "jimmyClay" },
			{ slug: "royKizer", name: "Roy Kizer", city: "Austin", state: "TX", vendorCourseKey: "royKizer" },
			{ slug: "morrisWilliams", name: "Morris Williams", city: "Austin", state: "TX", vendorCourseKey: "morrisWilliams" },
		],
	},
];
