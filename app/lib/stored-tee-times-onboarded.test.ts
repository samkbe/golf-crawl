import type { CourseSnapshot } from "@golf-crawl/db";
import { describe, expect, it, vi } from "vitest";
import { selectStored } from "./stored-tee-times";

vi.mock("@/app/lib/logger", () => ({ captureError: vi.fn() }));

const DATE = "2026-12-18";
const snapshot = (slug: string, refreshedAt: Date | null): CourseSnapshot => ({
	slug,
	name: slug,
	timezone: "America/Chicago",
	refreshProfile: "standard",
	vendor: "foreup",
	active: true,
	refreshedAt,
	teeTimes: [],
});

describe("courses without a live scraper (onboarded)", () => {
	const stale = new Date("2026-12-10T12:00:00Z");
	const now = new Date("2026-12-18T15:00:00Z");
	const hasLive = (slug: string) => slug === "riverside";

	it("serve a stale snapshot instead of trying a live scrape", () => {
		const { teeTimes, unavailable } = selectStored([snapshot("riverside", stale), snapshot("pecanValley", stale)], DATE, now, hasLive);
		expect([...teeTimes.keys()]).toEqual(["pecanValley"]);
		expect(unavailable.size).toBe(0);
	});

	it("report unavailable, not loading, before the worker's first scrape", () => {
		expect(selectStored([snapshot("pecanValley", null)], DATE, now, hasLive).unavailable).toEqual(new Set(["pecanValley"]));
	});
});
