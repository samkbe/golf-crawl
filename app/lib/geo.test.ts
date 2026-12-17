import { describe, expect, it } from "vitest";
import { COURSE_LOCATIONS } from "@/app/data/locations";
import { courses } from "@/app/courses";
import { destination, distanceMiles } from "./geo";

const austin = { lat: 30.2672, lng: -97.7431 };

describe("geo", () => {
	it("measures straight-line miles", () => {
		const sanAntonio = { lat: 29.4241, lng: -98.4936 };
		expect(distanceMiles(austin, sanAntonio)).toBeCloseTo(74, 0);
	});

	it("walks a distance and bearing that measures back the same", () => {
		const east = destination(austin, 35, 90);
		expect(distanceMiles(austin, east)).toBeCloseTo(35, 5);
		expect(east.lng).toBeGreaterThan(austin.lng);
	});
});

describe("course locations", () => {
	it("has a location for every scraped course, keyed the same", () => {
		const located = new Set(COURSE_LOCATIONS.map((c) => c.key));
		expect(courses.map((c) => c.key).filter((k) => !located.has(k))).toEqual([]);
		expect(COURSE_LOCATIONS).toHaveLength(courses.length);
	});
});
