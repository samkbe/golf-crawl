import { describe, expect, it } from "vitest";
import { chipDate, longDate, matchingQuickDate, quickDates, resolveDateParam, toIsoDate, upcomingSaturday } from "./dates";

// Local-time dates, so these pass in any time zone.
const tue = new Date(2026, 11, 15, 9, 30); // Tue Dec 15 2026

describe("date param", () => {
	it("accepts today, tomorrow and future YYYY-MM-DD", () => {
		expect(toIsoDate(resolveDateParam("today", tue)!)).toBe("2026-12-15");
		expect(toIsoDate(resolveDateParam("tomorrow", tue)!)).toBe("2026-12-16");
		expect(toIsoDate(resolveDateParam("2026-12-19", tue)!)).toBe("2026-12-19");
	});

	it("ignores past, malformed and missing dates", () => {
		expect(resolveDateParam("2026-12-14", tue)).toBeUndefined();
		expect(resolveDateParam("12/19/2026", tue)).toBeUndefined();
		expect(resolveDateParam("2026-13-40", tue)).toBeUndefined();
		expect(resolveDateParam(null, tue)).toBeUndefined();
	});
});

describe("quick date chips", () => {
	it("offers today, tomorrow and the upcoming Saturday", () => {
		expect(quickDates(tue).map((c) => [c.label, toIsoDate(c.date)])).toEqual([
			["Today", "2026-12-15"],
			["Tomorrow", "2026-12-16"],
			["Sat 19", "2026-12-19"],
		]);
	});

	it("skips to next week's Saturday when Saturday is today or tomorrow", () => {
		expect(toIsoDate(upcomingSaturday(new Date(2026, 11, 18)))).toBe("2026-12-26"); // Fri: tomorrow is Sat 19
		expect(toIsoDate(upcomingSaturday(new Date(2026, 11, 19)))).toBe("2026-12-26"); // Sat
		expect(toIsoDate(upcomingSaturday(new Date(2026, 11, 17)))).toBe("2026-12-19"); // Thu
	});

	it("matches a date to its chip", () => {
		expect(matchingQuickDate(new Date(2026, 11, 19), tue)?.id).toBe("saturday");
		expect(matchingQuickDate(new Date(2026, 11, 23), tue)).toBeUndefined();
	});

	it("formats labels", () => {
		expect(longDate(new Date(2026, 11, 19))).toBe("Saturday, Dec 19");
		expect(chipDate(new Date(2026, 11, 23))).toBe("Wed 23");
	});
});
