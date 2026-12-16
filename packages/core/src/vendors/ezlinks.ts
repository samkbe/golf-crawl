import { z } from "zod";
import { defineAdapter } from "./adapter";
import { callBrowserService, parseServiceTeeTimes } from "./browser-service";

const configSchema = z.object({
	/** e.g. https://starranchgolf.ezlinksgolf.com (stored without a trailing slash). */
	facilityUrl: z.url().transform((u) => u.replace(/\/+$/, "")),
	facilityId: z.number().int().positive(),
});

const bookingUrl = (facilityUrl: string) => `${facilityUrl}/index.html#/search`;

/** Cloudflare Turnstile + residential proxy: runs in the browser service. */
export const ezlinks = defineAdapter({
	vendor: "ezlinks",
	configSchema,

	fetch(ctx, { config, date }) {
		return callBrowserService(ctx, "ezlinks", "/scrape", {
			date,
			facilityUrl: config.facilityUrl,
			facilityId: config.facilityId,
			courseName: new URL(config.facilityUrl).hostname,
			bookingLink: bookingUrl(config.facilityUrl),
		});
	},

	parse(raw, { config }) {
		return parseServiceTeeTimes(raw, "ezlinks", bookingUrl(config.facilityUrl));
	},
});
