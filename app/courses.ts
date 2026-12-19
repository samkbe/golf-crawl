import type { TeeTime } from "@/app/types";
import { scrapeCrystalFalls } from "@/app/scrape/courses/crystal-falls";
import { scrapeShadowGlen } from "@/app/scrape/courses/shadow-glen";
import { scrapeHarveyPenick } from "@/app/scrape/courses/harvey-penick";
import { scrapeFalconhead } from "@/app/scrape/courses/falconhead";
import { scrapeAveryRanch } from "@/app/scrape/courses/avery-ranch";
import { scrapeTeravista } from "@/app/scrape/courses/teravista";
import { scrapeRiverside } from "@/app/scrape/courses/riverside";
import { scrapeColovista } from "@/app/scrape/courses/colovista";
import { scrapeForestCreek } from "@/app/scrape/courses/forest-creek";
import { golfAtxResults } from "@/app/scrape/courses/golf-atx";
import { scrapeStarRanch } from "./scrape/courses/star-ranch";
import { scrapeDoubleJRanch } from "./scrape/courses/double-j-ranch";
import { scrapeKissingTree } from "./scrape/courses/kissing-tree";
import { scrapeGreyRock } from "./scrape/courses/grey-rock";
import { scrapeLostPines } from "./scrape/courses/lost-pines";
import { scrapePlumCreek } from "./scrape/courses/plum-creek";
import type { Platform } from "./types";
import type { Browser } from "puppeteer";

// Live scrapers: how the app fetches a course's tee times at search time, for courses
// the worker doesn't keep fresh in Postgres (paused targets, stale data, or a database
// outage). Keyed by the course's slug in the database.
//
// This is NOT the course list. Which courses exist, their names and where they are
// come from the courses table (see app/lib/catalog.ts). A listed course without an
// entry here is served from the database only.

export type LiveScraper = {
	key: string;
	platform: Platform;
	fetchFunction: (date: string, browser: Browser, golfAtxcourse?: string) => Promise<TeeTime[] | undefined>;
};

export const liveScrapers: LiveScraper[] = [
	{ key: "crystalFalls", platform: "teeitup", fetchFunction: scrapeCrystalFalls },
	{ key: "shadowGlen", platform: "teeitup", fetchFunction: scrapeShadowGlen },
	{ key: "harveyPenick", platform: "teeitup", fetchFunction: scrapeHarveyPenick },
	{ key: "falconhead", platform: "golfback", fetchFunction: scrapeFalconhead },
	{ key: "averyRanch", platform: "golfback", fetchFunction: scrapeAveryRanch },
	{ key: "teravista", platform: "golfback", fetchFunction: scrapeTeravista },
	{ key: "riverside", platform: "foreup", fetchFunction: scrapeRiverside },
	{ key: "colovista", platform: "foreup", fetchFunction: scrapeColovista },
	{ key: "forestCreek", platform: "chronogolf", fetchFunction: scrapeForestCreek },
	{ key: "lions", platform: "golfatx", fetchFunction: golfAtxResults },
	{ key: "jimmyClay", platform: "golfatx", fetchFunction: golfAtxResults },
	{ key: "royKizer", platform: "golfatx", fetchFunction: golfAtxResults },
	{ key: "morrisWilliams", platform: "golfatx", fetchFunction: golfAtxResults },
	{ key: "starRanch", platform: "ezlinks", fetchFunction: scrapeStarRanch },
	{ key: "doubleJRanch", platform: "clubprophet", fetchFunction: scrapeDoubleJRanch },
	{ key: "kissingTree", platform: "golfwithaccess", fetchFunction: scrapeKissingTree },
	{ key: "greyRock", platform: "ezlinks", fetchFunction: scrapeGreyRock },
	{ key: "lostPines", platform: "ezlinks", fetchFunction: scrapeLostPines },
	{ key: "plumCreek", platform: "clubprophet", fetchFunction: scrapePlumCreek },
];
