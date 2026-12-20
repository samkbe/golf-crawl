import { describe, expect, it } from "vitest";
import { writeCsv } from "./csv";
import { importSource } from "./import";

const COLS = ["course_id", "source_id", "name", "course_type", "type_confidence", "city", "county", "metro", "lat", "lon", "website", "tee_time_url"];
const source = (rows: Record<string, string>[]) => writeCsv(COLS, rows);
const base = { course_type: "daily_fee", type_confidence: "guess", city: "Austin", county: "Travis", metro: "Austin", lat: "30.1", lon: "-97.7" };

describe("importSource", () => {
	const csv = source([
		{ ...base, course_id: "tx-1", source_id: "s-1", name: "Private Hills Country Club", course_type: "private_or_semi_private" },
		{ ...base, course_id: "tx-2", source_id: "2b4c305f-9e4e-43d8-be88-8db592c63024", name: "Avery Ranch Golf Club" },
		{ ...base, course_id: "tx-3", source_id: "s-3", name: "Pecan Golf Course", tee_time_url: "https://foreupsoftware.com/index.php/booking/1/2" },
		{ ...base, course_id: "tx-4", source_id: "s-4", name: "Riverside Golf Course", county: "El Paso", city: "El Paso" },
		{ ...base, course_id: "tx-5", source_id: "s-5", name: "Base Course", course_type: "military" },
	]);

	it("skips private and military courses and links ones already on the site", () => {
		const rows = importSource(csv, []);
		expect(rows.map((r) => r.status)).toEqual(["skipped", "live", "found", "todo", "skipped"]);
		expect(rows[1]).toMatchObject({ slug: "averyRanch" });
		expect(rows[2]).toMatchObject({ slug: "pecan", vendor: "foreup", vendor_config: '{"facilityId":"1","scheduleId":"2"}' });
		// "riverside" is taken by the existing Austin course.
		expect(rows[3]).toMatchObject({ slug: "riversideElPaso", display_name: "Riverside", timezone: "America/Denver", lng: "-97.7" });
	});

	it("keeps research on re-import and refreshes the source columns", () => {
		const first = importSource(csv, []);
		Object.assign(first[3]!, { status: "unsupported", vendor: "golfnow", note: "checked" });
		const again = importSource(csv.replace("Riverside Golf Course", "Riverside Golf Course (renamed)"), first);
		expect(again).toHaveLength(5);
		expect(again[3]).toMatchObject({ status: "unsupported", vendor: "golfnow", note: "checked", name: "Riverside Golf Course (renamed)" });
	});
});
