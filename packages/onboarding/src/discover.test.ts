import { describe, expect, it } from "vitest";
import { detectBooking, type Detection } from "./detect";
import { applyDiscovery, bookingKey, discover, sameCourse, type Claims, type DiscoverDeps } from "./discover";
import type { Place } from "./places";
import { emptyRow, type ProgressRow } from "./progress";

const place = (fields: Partial<Place>): Place => ({ id: "p1", name: "Pecan Valley Golf Club", website: "https://pecan.example.com", status: "OPERATIONAL", isGolfCourse: true, distanceKm: 0.3, ...fields });
const row = (fields: Partial<ProgressRow> = {}): ProgressRow => ({ ...emptyRow(), course_id: "tx-1", name: "Pecan Valley Golf Course", status: "todo", ...fields });
const deps = (p: Place | undefined, found: Detection[] = []): DiscoverDeps => ({
	findPlace: async () => ({ place: p }),
	browse: async () => ({ urls: [], visited: ["https://pecan.example.com"], detections: found }),
	complete: async (d) => ({ detection: d }),
});
const claims = (): Claims => ({ places: new Map(), bookings: new Map() });
const foreup = detectBooking("https://foreupsoftware.com/index.php/booking/1/2")!;

describe("discover", () => {
	it("matches names on distinctive words only", () => {
		expect(sameCourse("Pecan Valley Golf Course", "Pecan Valley Golf Club")).toBe(true);
		expect(sameCourse("Pine Forest Golf Club, a Buttross Golf Club", "ColoVista Golf Club")).toBe(false);
		expect(sameCourse("Cooper's Golf Park", "Coopers Golf")).toBe(true);
	});

	it("finds the booking system through Google's website", async () => {
		const r = row();
		expect(applyDiscovery(r, await discover(r, deps(place({}), [foreup])), claims())).toBe("found");
		expect(r).toMatchObject({ vendor: "foreup", vendor_config: '{"facilityId":"1","scheduleId":"2"}', place_id: "p1" });
	});

	it("doesn't research a neighbor Google returned instead", async () => {
		const browse = deps(place({ name: "ColoVista Golf Club" }), [foreup]);
		const r = row({ name: "Pine Forest Golf Club" });
		const d = await discover(r, browse);
		expect(d.browse).toBeUndefined();
		expect(applyDiscovery(r, d, claims())).toBe("needs_research");
		expect(r.note).toContain('"ColoVista Golf Club", not this course');
		expect(r.vendor).toBe("");
	});

	it("skips closed courses and second listings of the same place", async () => {
		const closed = row();
		expect(applyDiscovery(closed, await discover(closed, deps(place({ status: "CLOSED_PERMANENTLY" }))), claims())).toBe("skipped");

		const c = claims();
		applyDiscovery(row(), await discover(row(), deps(place({}), [foreup])), c);
		const again = row({ course_id: "tx-2" });
		expect(applyDiscovery(again, await discover(again, deps(place({}), [foreup])), c)).toBe("skipped");
		expect(again.note).toContain("same Google place as tx-1");
	});

	it("flags a booking that's already on the site, whatever the key order", async () => {
		const c = claims();
		c.bookings.set(bookingKey("teeitup", { alias: "x", facilityId: "5", domain: "teeitup.golf" }), "harveyPenick");
		const d = detectBooking("https://x.book.teeitup.golf/?course=5")!;
		const r = row();
		expect(applyDiscovery(r, await discover(r, deps(place({}), [d])), c)).toBe("needs_research");
		expect(r.note).toContain("same booking as harveyPenick");
	});
});
