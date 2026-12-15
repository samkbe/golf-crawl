import { describe, expect, it } from "vitest";
import type { ParsedTeeTime } from "../types";
import { foreup } from "./foreup";
import { golfback } from "./golfback";
import { teeitup } from "./teeitup";
import foreupRiverside from "./__fixtures__/foreup-riverside.json";
import foreupColovista from "./__fixtures__/foreup-colovista.json";
import teeitupShadowglen from "./__fixtures__/teeitup-shadowglen.json";
import teeitupHarvey from "./__fixtures__/teeitup-harvey.json";
import golfbackTeravista from "./__fixtures__/golfback-teravista.json";
import golfbackAvery from "./__fixtures__/golfback-avery.json";

const TZ = "America/Chicago";
const DATE = "2026-12-13";

function expectWellFormed(teeTimes: ParsedTeeTime[]) {
	expect(teeTimes.length).toBeGreaterThan(0);
	for (const t of teeTimes) {
		expect(Number.isNaN(t.startsAt.getTime())).toBe(false);
		expect(t.minPlayers).toBeGreaterThanOrEqual(1);
		expect(t.maxPlayers).toBeGreaterThanOrEqual(t.minPlayers);
		expect(t.maxPlayers).toBeLessThanOrEqual(4);
		if (t.priceCents != null) expect(Number.isInteger(t.priceCents)).toBe(true);
	}
}

describe("foreup.parse", () => {
	const riverside = { config: { facilityId: "21469", scheduleId: "7880" }, date: DATE, timezone: TZ };

	it("converts local Central time to UTC and dollars to cents", () => {
		const teeTimes = foreup.parse(foreupRiverside, riverside);
		expectWellFormed(teeTimes);
		expect(teeTimes[0]).toEqual({
			startsAt: new Date("2026-12-13T16:00:00Z"),
			holes: 18,
			minPlayers: 1,
			maxPlayers: 1,
			priceCents: 5200,
			bookingUrl: "https://foreupsoftware.com/index.php/booking/21469/7880#/teetimes",
		});
	});

	it("parses a booking-class course", () => {
		const teeTimes = foreup.parse(foreupColovista, {
			config: { facilityId: "20676", scheduleId: "5414", bookingClass: "6283" },
			date: DATE,
			timezone: TZ,
		});
		expectWellFormed(teeTimes);
		expect(teeTimes[0]).toMatchObject({ startsAt: new Date("2026-12-13T13:00:00Z"), maxPlayers: 2, priceCents: 6700 });
	});

	it("drops fully booked tee times", () => {
		const full = [{ ...foreupRiverside[0], available_spots: 0 }];
		expect(foreup.parse(full, riverside)).toEqual([]);
	});

	it("throws a schema error when the shape changes", () => {
		expect(() => foreup.parse({ times: [] }, riverside)).toThrow(expect.objectContaining({ kind: "schema" }));
	});
});

describe("teeitup.parse", () => {
	it("parses an 18-hole-only course and keeps prices in cents", () => {
		const teeTimes = teeitup.parse(teeitupShadowglen, {
			config: { alias: "shadowglen-golf-club", facilityId: "591", domain: "teeitup.com" },
			date: DATE,
			timezone: TZ,
		});
		expectWellFormed(teeTimes);
		expect(teeTimes).toHaveLength(8);
		expect(teeTimes[0]).toEqual({
			startsAt: new Date("2026-12-13T12:30:00Z"),
			holes: 18,
			minPlayers: 1,
			maxPlayers: 4,
			priceCents: 15000,
			bookingUrl: "https://shadowglen-golf-club.book.teeitup.com/?course=591&date=2026-12-13&max=999999",
		});
	});

	it("emits one row per hole count and prefers the cart rate", () => {
		const teeTimes = teeitup.parse(teeitupHarvey, {
			config: { alias: "harvey-penick-golf-campus", facilityId: "1020", domain: "teeitup.golf" },
			date: DATE,
			timezone: TZ,
		});
		expectWellFormed(teeTimes);
		const at2pm = teeTimes.filter((t) => t.startsAt.toISOString() === "2026-12-13T14:00:00.000Z");
		expect(at2pm.map((t) => [t.holes, t.priceCents, t.minPlayers])).toEqual([
			[18, 6000, 2],
			[9, 4000, 2],
		]);
		expect(teeTimes[0]?.bookingUrl).toContain("harvey-penick-golf-campus.book.teeitup.golf");
	});
});

describe("golfback.parse", () => {
	const teravista = {
		config: { courseId: "609b3b52-0b5f-4cd5-a68b-9fdfcb7c6676" },
		date: DATE,
		timezone: TZ,
	};

	it("converts local time to UTC and uses the primary price", () => {
		const teeTimes = golfback.parse(golfbackTeravista, teravista);
		expectWellFormed(teeTimes);
		expect(teeTimes[0]).toEqual({
			startsAt: new Date("2026-12-13T13:44:00Z"),
			holes: 18,
			minPlayers: 1,
			maxPlayers: 1,
			priceCents: 14400,
			bookingUrl: "https://golfback.com/#/course/609b3b52-0b5f-4cd5-a68b-9fdfcb7c6676/date/2026-12-13",
		});
	});

	it("parses a second course", () => {
		const teeTimes = golfback.parse(golfbackAvery, {
			config: { courseId: "f06840ec-1229-4d06-b1d9-435573939990" },
			date: DATE,
			timezone: TZ,
		});
		expectWellFormed(teeTimes);
		expect(teeTimes[1]).toMatchObject({ minPlayers: 1, maxPlayers: 2, priceCents: 16300 });
	});

	it("skips unavailable tee times", () => {
		const raw = { data: golfbackTeravista.data.map((e) => ({ ...e, isAvailable: false })) };
		expect(golfback.parse(raw, teravista)).toEqual([]);
	});
});

describe("config schemas", () => {
	it("rejects malformed configs", () => {
		expect(foreup.configSchema.safeParse({ facilityId: "21469" }).success).toBe(false);
		expect(teeitup.configSchema.safeParse({ alias: "Has Spaces", facilityId: "591" }).success).toBe(false);
		expect(golfback.configSchema.safeParse({ courseId: "not-a-uuid" }).success).toBe(false);
	});

	it("defaults the TeeItUp domain", () => {
		expect(teeitup.configSchema.parse({ alias: "shadowglen-golf-club", facilityId: "591" }).domain).toBe(
			"teeitup.com"
		);
	});
});
