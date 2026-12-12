import { describe, expect, it } from "vitest";
import { HORIZON_DAYS, MAX_REFRESH_INTERVAL_MS, addDays, dayDiff, horizonDates, localToday, refreshIntervalMs } from "./schedule";

const MIN = 60_000;

describe("refresh tiers", () => {
	it("refreshes sooner dates more often", () => {
		expect(refreshIntervalMs("standard", 0)).toBe(15 * MIN);
		expect(refreshIntervalMs("standard", 1)).toBe(15 * MIN);
		expect(refreshIntervalMs("standard", 2)).toBe(60 * MIN);
		expect(refreshIntervalMs("standard", 6)).toBe(60 * MIN);
		expect(refreshIntervalMs("standard", 7)).toBe(360 * MIN);
		expect(refreshIntervalMs("standard", 13)).toBe(360 * MIN);
		expect(refreshIntervalMs("expensive", 0)).toBe(30 * MIN);
		expect(refreshIntervalMs("expensive", 13)).toBe(720 * MIN);
	});

	it("has no interval outside the horizon", () => {
		expect(refreshIntervalMs("standard", -1)).toBeUndefined();
		expect(refreshIntervalMs("standard", HORIZON_DAYS)).toBeUndefined();
		expect(MAX_REFRESH_INTERVAL_MS).toBe(720 * MIN);
	});
});

describe("local dates", () => {
	// 03:30 UTC on Dec 12 is still the evening of Dec 11 in Austin.
	const now = new Date("2026-12-12T03:30:00Z");

	it("uses the course's time zone for today", () => {
		expect(localToday("America/Chicago", now)).toBe("2026-12-11");
		expect(localToday("America/New_York", now)).toBe("2026-12-11");
		expect(localToday("Europe/London", now)).toBe("2026-12-12");
	});

	it("does calendar arithmetic across month, year and DST boundaries", () => {
		expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
		expect(addDays("2026-03-07", 1)).toBe("2026-03-08");
		expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
		expect(dayDiff("2026-12-11", "2026-12-24")).toBe(13);
		expect(dayDiff("2026-03-07", "2026-03-09")).toBe(2);
	});

	it("lists the horizon starting at local today", () => {
		const dates = horizonDates("America/Chicago", now);
		expect(dates).toHaveLength(HORIZON_DAYS);
		expect(dates[0]).toBe("2026-12-11");
		expect(dates.at(-1)).toBe("2026-12-24");
	});
});
