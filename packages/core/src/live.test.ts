/**
 * Hits the real vendor APIs. Skipped unless LIVE=1 (npm run test:live).
 * Not part of CI: vendors can legitimately return zero tee times on a given day.
 */
import { describe, expect, it } from "vitest";
import { runScrape } from "./runner";
import { getAdapter, type SupportedVendor } from "./vendors";

const targets: Array<{ name: string; vendor: SupportedVendor; config: unknown }> = [
	{ name: "Riverside", vendor: "foreup", config: { facilityId: "21469", scheduleId: "7880" } },
	{ name: "Colovista", vendor: "foreup", config: { facilityId: "20676", scheduleId: "5414", bookingClass: "6283" } },
	{ name: "Crystal Falls", vendor: "teeitup", config: { alias: "crystal-falls-golf-club-2", facilityId: "5741" } },
	{ name: "Shadowglen", vendor: "teeitup", config: { alias: "shadowglen-golf-club", facilityId: "591" } },
	{
		name: "Harvey Penick",
		vendor: "teeitup",
		config: { alias: "harvey-penick-golf-campus", facilityId: "1020", domain: "teeitup.golf" },
	},
	{ name: "Falconhead", vendor: "golfback", config: { courseId: "7a0c7c4d-0282-4524-b863-feab909fec10" } },
	{ name: "Avery Ranch", vendor: "golfback", config: { courseId: "f06840ec-1229-4d06-b1d9-435573939990" } },
	{ name: "Teravista", vendor: "golfback", config: { courseId: "609b3b52-0b5f-4cd5-a68b-9fdfcb7c6676" } },
];

const twoDaysOut = new Date(Date.now() + 2 * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });

describe.runIf(process.env.LIVE === "1")("live vendor APIs", () => {
	it.each(targets)("$name ($vendor)", async ({ vendor, config }) => {
		const result = await runScrape(getAdapter(vendor)!, { config, date: twoDaysOut, timezone: "America/Chicago" });
		console.log(`${vendor}: ${result.teeTimes.length} tee times in ${result.durationMs} ms`);
		expect(result.teeTimes.length).toBeGreaterThanOrEqual(0);
	}, 30_000);
});
