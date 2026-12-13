import { z } from "zod";
import { defineAdapter } from "./adapter";
import { callBrowserService, parseServiceTeeTimes } from "./browser-service";

const digits = z.string().regex(/^\d+$/);

const configSchema = z.object({
	clubId: digits,
	courseId: digits,
	/** The public-rate affiliation type the widget uses for this course. */
	affiliationTypeId: digits,
});

const bookingUrl = (c: z.infer<typeof configSchema>, date: string) =>
	`https://www.chronogolf.com/club/${c.clubId}/widget?medium=widget&source=club#?course_id=${c.courseId}&nb_holes=18&date=${date}`;

/** Runs in the browser service, like EzLinks. */
export const chronogolf = defineAdapter({
	vendor: "chronogolf",
	configSchema,

	fetch(ctx, { config, date }) {
		return callBrowserService(ctx, "chronogolf", "/scrape-chronogolf", {
			date,
			...config,
			courseName: `club ${config.clubId}`,
			bookingLink: bookingUrl(config, date),
		});
	},

	parse(raw, { config, date }) {
		return parseServiceTeeTimes(raw, "chronogolf", bookingUrl(config, date));
	},
});
