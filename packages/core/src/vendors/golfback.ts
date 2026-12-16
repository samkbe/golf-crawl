import { z } from "zod";
import { fetchJson } from "../http";
import type { ParsedTeeTime } from "../types";
import { defineAdapter } from "./adapter";
import { dollarsToCents, localToUtc, parseWith, toHoles } from "./parse-helpers";

const API_URL = "https://api.golfback.com/api/v1/courses";

const configSchema = z.object({
	/** UUID in the booking URL: golfback.com/#/course/{courseId} */
	courseId: z.uuid(),
});

const responseSchema = z.object({
	data: z.array(
		z.object({
			localDateTime: z.string(),
			isAvailable: z.boolean(),
			playersMin: z.number(),
			playersMax: z.number(),
			/** Prices are in dollars. */
			primaryPrices: z.array(z.object({ holes: z.number(), price: z.number() })).default([]),
			rates: z.array(z.object({ holes: z.number().optional(), isPrimary: z.boolean(), price: z.number() })),
		})
	),
});

export const golfback = defineAdapter({
	vendor: "golfback",
	configSchema,

	// GolfBack answers 200 with an empty body when no user agent is sent; fetchJson
	// always sends one and classifies an empty body as "blocked".
	fetch(ctx, { config, date }) {
		return fetchJson(ctx, "golfback", `${API_URL}/${config.courseId}/date/${date}/teetimes`, {
			method: "POST",
			headers: { "content-type": "application/json;charset=UTF-8" },
			body: JSON.stringify({ sessionId: null }),
		});
	},

	parse(raw, { config, date, timezone }) {
		const { data } = parseWith(responseSchema, raw, "golfback");
		const bookingUrl = `https://golfback.com/#/course/${config.courseId}/date/${date}`;
		const teeTimes: ParsedTeeTime[] = [];

		for (const entry of data) {
			if (!entry.isAvailable || entry.playersMax <= 0) continue;

			const base = {
				startsAt: localToUtc(entry.localDateTime, timezone),
				minPlayers: entry.playersMin,
				maxPlayers: entry.playersMax,
				bookingUrl,
			};

			if (entry.primaryPrices.length > 0) {
				for (const p of entry.primaryPrices) {
					teeTimes.push({ ...base, holes: toHoles(p.holes), priceCents: dollarsToCents(p.price) });
				}
			} else {
				const rate = entry.rates.find((r) => r.isPrimary) ?? entry.rates[0];
				teeTimes.push({ ...base, holes: toHoles(rate?.holes), priceCents: dollarsToCents(rate?.price) });
			}
		}
		return teeTimes;
	},
});
