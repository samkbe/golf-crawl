import { describe, expect, it } from "vitest";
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
