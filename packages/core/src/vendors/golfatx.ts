import { z } from "zod";
import { ScrapeError } from "../errors";
import { defineAdapter } from "./adapter";
import { callBrowserService } from "./browser-service";
import { localToUtc, parseWith } from "./parse-helpers";

const BOOKING_URL = "https://txaustinweb.myvscloud.com/webtrac/web/search.html?display=detail&module=GR";
/** The site doesn't show prices, so this is a placeholder carried over from the old scraper. */
const PLACEHOLDER_PRICE_CENTS = 6000;

/** Course names as the site shows them → courses.vendor_course_key. */
const COURSE_KEYS: Record<string, string> = {
	"Jimmy Clay Golf Course": "jimmyClay",
	"Roy Kizer Golf Course": "royKizer",
	"Morris Williams Golf Course": "morrisWilliams",
	"Lions Municipal Golf Course": "lions",
};

const responseSchema = z.object({
	rows: z.array(
		z.object({
			course: z.string(),
			date: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/),
			time: z.string().regex(/^\d{1,2}:\d{2} [ap]m$/i),
			openSlots: z.string().regex(/^\d+$/),
		})
	),
});

/** "12/18/2026", "3:10 pm" → "2026-12-18 15:10" */
function toLocalDateTime(date: string, time: string): string {
	const [mm, dd, yyyy] = date.split("/");
	const [clock, meridiem] = time.toLowerCase().split(" ");
	const [hour, minute] = clock!.split(":");
	const hour24 = (Number(hour) % 12) + (meridiem === "pm" ? 12 : 0);
	return `${yyyy}-${mm}-${dd} ${String(hour24).padStart(2, "0")}:${minute}`;
}

/** City of Austin courses. One scrape covers all four; runs in the browser service, like EzLinks. */
export const golfatx = defineAdapter({
	vendor: "golfatx",
	configSchema: z.object({ site: z.literal("txaustinweb") }),

	fetch(ctx, { date }) {
		return callBrowserService(ctx, "golfatx", "/scrape-golfatx", { date });
	},

	parse(raw, { timezone }) {
		const { rows } = parseWith(responseSchema, raw, "golfatx");
		return rows
			.map((row) => {
				const courseKey = COURSE_KEYS[row.course];
				// Dropping a renamed course would make it look sold out.
				if (!courseKey) throw new ScrapeError("schema", "golfatx", `Unknown course "${row.course}"`);
				return {
					courseKey,
					startsAt: localToUtc(toLocalDateTime(row.date, row.time), timezone),
					holes: 18 as const, // The search asks for 18 holes.
					minPlayers: 1,
					maxPlayers: Number(row.openSlots),
					priceCents: PLACEHOLDER_PRICE_CENTS,
					bookingUrl: BOOKING_URL,
				};
			})
			.filter((t) => t.maxPlayers > 0);
	},
});
