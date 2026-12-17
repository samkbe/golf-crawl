import { describe, expect, it } from "vitest";
import { buildSearchQuery, parseSearchParams } from "./searchParams";

describe("search URL params", () => {
	it("defaults to Austin at its preset radius", () => {
		expect(parseSearchParams({})).toMatchObject({ regionSlug: "austin", radiusMiles: 35, date: null, excludedKeys: [] });
	});

	it("falls back to Austin for an unknown city", () => {
		expect(parseSearchParams({ near: "atlantis" }).regionSlug).toBe("austin");
		expect(parseSearchParams({ near: "Dallas" }).regionSlug).toBe("dallas");
	});

	it("lets an exact point win over a city", () => {
		const state = parseSearchParams({ near: "dallas", lat: "30.52", lng: "-97.65" });
		expect(state.regionSlug).toBeNull();
		expect(state.center).toEqual({ lat: 30.52, lng: -97.65 });
	});

	it("clamps the radius to 5-100 miles", () => {
		expect(parseSearchParams({ radius: "1" }).radiusMiles).toBe(5);
		expect(parseSearchParams({ radius: "500" }).radiusMiles).toBe(100);
		expect(parseSearchParams({ radius: "abc" }).radiusMiles).toBe(35);
	});

	it("keeps only recognizable dates and parses excluded courses", () => {
		expect(parseSearchParams({ date: "tomorrow" }).date).toBe("tomorrow");
		expect(parseSearchParams({ date: "next week" }).date).toBeNull();
		expect(parseSearchParams({ exclude: "lions, riverside,," }).excludedKeys).toEqual(["lions", "riverside"]);
	});

	it("round-trips through the URL", () => {
		const state = parseSearchParams({ lat: "30.5", lng: "-97.7", radius: "15", date: "2026-12-19", exclude: "lions" });
		const query = buildSearchQuery(state);
		expect(query).toBe("lat=30.5000&lng=-97.7000&radius=15&date=2026-12-19&exclude=lions");
		expect(parseSearchParams(Object.fromEntries(new URLSearchParams(query)))).toEqual(state);
	});
});
