import { z } from "zod";
import { fetchJson } from "../http";
import type { ParsedTeeTime } from "../types";
import { defineAdapter } from "./adapter";
import { dollarsToCents, localToUtc, parseWith, toHoles, toMmDdYyyy } from "./parse-helpers";

const API_URL = "https://foreupsoftware.com/index.php/api/booking/times";

const configSchema = z.object({
	/** Numeric ID in the booking URL: /booking/{facilityId}/{scheduleId} */
	facilityId: z.string().regex(/^\d+$/),
	scheduleId: z.string().regex(/^\d+$/),
	/** Some courses only expose public tee times under a specific booking class. */
	bookingClass: z.string().regex(/^\d+$/).optional(),
});

const responseSchema = z.array(
	z.object({
		time: z.string(),
		available_spots: z.number(),
		minimum_players: z.coerce.number().optional(),
		holes: z.union([z.number(), z.string()]),
		green_fee: z.number().nullable().optional(),
	})
);

export const foreup = defineAdapter({
	vendor: "foreup",
	configSchema,

	fetch(ctx, { config, date }) {
		const params = new URLSearchParams({
			time: "all",
			date: toMmDdYyyy(date),
			holes: "all",
			players: "0",
			schedule_id: config.scheduleId,
			"schedule_ids[]": config.scheduleId,
			specials_only: "0",
			api_key: "no_limits",
		});
		if (config.bookingClass) params.set("booking_class", config.bookingClass);
		return fetchJson(ctx, "foreup", `${API_URL}?${params}`);
	},

	parse(raw, { config, timezone }) {
		const entries = parseWith(responseSchema, raw, "foreup");
		const bookingUrl = `https://foreupsoftware.com/index.php/booking/${config.facilityId}/${config.scheduleId}#/teetimes`;

		return entries
			.filter((e) => e.available_spots > 0)
			.map(
				(e): ParsedTeeTime => ({
					startsAt: localToUtc(e.time, timezone),
					holes: toHoles(e.holes),
					minPlayers: Math.min(e.minimum_players ?? 1, e.available_spots),
					maxPlayers: e.available_spots,
					priceCents: dollarsToCents(e.green_fee),
					bookingUrl,
				})
			);
	},
});
