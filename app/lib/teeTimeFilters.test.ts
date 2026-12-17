import { describe, expect, it } from "vitest";
import type { TeeTime } from "@/app/types";
import {
	asOfLabel,
	DEFAULT_FILTERS,
	applyFilters,
	austinTime,
	openSpots,
	playersChipLabel,
	priceChipLabel,
	timeChipLabel,
} from "./teeTimeFilters";

// Dec 19 2026 in Austin is UTC-6.
const tt = (utc: string, courseKey: string, price: number | undefined, openSlots = "4"): TeeTime => ({
	date: new Date(utc),
	courseName: courseKey,
	courseKey,
	price,
	openSlots,
});
const teeTimes = [
	tt("2026-12-19T13:10:00Z", "greyRock", 79, "2"), // 7:10 AM
	tt("2026-12-19T12:50:00Z", "lions", 42, "4"), // 6:50 AM
	tt("2026-12-19T20:00:00Z", "riverside", undefined, "1"), // 2:00 PM, no price
	tt("2026-12-19T14:20:00Z", "riverside", 38, "3"), // 8:20 AM
];
const miles = { lions: 2, riverside: 3, greyRock: 10 };
const keys = (list: TeeTime[]) => list.map((t) => `${t.courseKey}@${austinTime(t.date)}`);

describe("applyFilters", () => {
	it("sorts by start time by default and keeps everything", () => {
		expect(keys(applyFilters(teeTimes, DEFAULT_FILTERS, miles))).toEqual([
			"lions@6:50 AM",
			"greyRock@7:10 AM",
			"riverside@8:20 AM",
			"riverside@2:00 PM",
		]);
	});

	it("filters on Austin time", () => {
		const before8 = applyFilters(teeTimes, { ...DEFAULT_FILTERS, time: [5 * 60, 8 * 60] }, miles);
		expect(keys(before8)).toEqual(["lions@6:50 AM", "greyRock@7:10 AM"]);
	});

	it("drops unpriced tee times only when a price filter is on", () => {
		const under50 = applyFilters(teeTimes, { ...DEFAULT_FILTERS, price: [0, 50] }, miles);
		expect(keys(under50)).toEqual(["lions@6:50 AM", "riverside@8:20 AM"]);
	});

	it("filters on open spots", () => {
		const twoPlus = applyFilters(teeTimes, { ...DEFAULT_FILTERS, players: [2, 4] }, miles);
		expect(twoPlus).toHaveLength(3);
	});

	it("sorts by price (unpriced last) and by distance", () => {
		expect(keys(applyFilters(teeTimes, { ...DEFAULT_FILTERS, sort: "price" }, miles)).at(-1)).toBe("riverside@2:00 PM");
		expect(keys(applyFilters(teeTimes, { ...DEFAULT_FILTERS, sort: "distance" }, miles))).toEqual([
			"lions@6:50 AM",
			"riverside@8:20 AM",
			"riverside@2:00 PM",
			"greyRock@7:10 AM",
		]);
	});

	it("doesn't change the input array", () => {
		const copy = [...teeTimes];
		applyFilters(teeTimes, { ...DEFAULT_FILTERS, sort: "price" }, miles);
		expect(teeTimes).toEqual(copy);
	});
});

describe("chip labels", () => {
	it("describes each filter briefly", () => {
		expect(timeChipLabel([5 * 60, 21 * 60])).toBe("Any time");
		expect(timeChipLabel([5 * 60, 10 * 60])).toBe("Before 10 AM");
		expect(timeChipLabel([13 * 60 + 30, 21 * 60])).toBe("After 1:30 PM");
		expect(timeChipLabel([7 * 60, 14 * 60])).toBe("7 AM – 2 PM");
		expect(priceChipLabel([0, 300])).toBe("Any price");
		expect(priceChipLabel([0, 60])).toBe("Under $60");
		expect(priceChipLabel([40, 80])).toBe("$40 – $80");
		expect(playersChipLabel([1, 4])).toBe("Any players");
		expect(playersChipLabel([2, 4])).toBe("2+ players");
		expect(playersChipLabel([1, 1])).toBe("1 player");
	});

	it("reads the first number of an open-spots string", () => {
		expect(openSpots("2-4")).toBe(2);
		expect(openSpots(undefined)).toBe(0);
	});
});

describe("asOfLabel", () => {
	// 2:15 PM in Austin on Dec 16 (UTC-6).
	const now = new Date("2026-12-16T20:15:00Z");
	it("shows just the time for today in Austin", () => {
		expect(asOfLabel(new Date("2026-12-16T19:05:00Z"), now)).toBe("as of 1:05 PM");
	});
	it("adds the day when the data is from an earlier day", () => {
		expect(asOfLabel(new Date("2026-12-14T15:30:00Z"), now)).toBe("as of Dec 14, 9:30 AM");
	});
	it("uses Austin's day, not UTC's", () => {
		// 11:30 PM Dec 15 in Austin is already Dec 16 in UTC.
		expect(asOfLabel(new Date("2026-12-16T05:30:00Z"), now)).toBe("as of Dec 15, 11:30 PM");
	});
});
