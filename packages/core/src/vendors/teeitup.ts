import { z } from "zod";
import { fetchJson } from "../http";
import type { ParsedTeeTime } from "../types";
import { defineAdapter } from "./adapter";
import { parseWith, toHoles } from "./parse-helpers";

const API_URL = "https://phx-api-be-east-1b.kenna.io/v2/tee-times";

const configSchema = z.object({
	/** Subdomain of the booking site: {alias}.book.teeitup.com */
	alias: z.string().regex(/^[a-z0-9-]+$/),
	/** The ?course= value in the booking URL. */
	facilityId: z.string().regex(/^\d+$/),
	/** A few courses book on teeitup.golf instead of teeitup.com. */
	domain: z.enum(["teeitup.com", "teeitup.golf"]).default("teeitup.com"),
});

const rateSchema = z.object({
	holes: z.number().optional(),
	allowedPlayers: z.array(z.number()),
	/** Prices are in cents. */
	greenFeeCart: z.number().optional(),
	greenFeeWalking: z.number().optional(),
});

const responseSchema = z.array(
	z.object({
		teetimes: z.array(
			z.object({
				teetime: z.string(),
				rates: z.array(rateSchema),
			})
		),
	})
);

type Rate = z.infer<typeof rateSchema>;

export const teeitup = defineAdapter({
	vendor: "teeitup",
	configSchema,

	fetch(ctx, { config, date }) {
		const params = new URLSearchParams({ date, facilityIds: config.facilityId });
		return fetchJson(ctx, "teeitup", `${API_URL}?${params}`, {
			headers: { "x-be-alias": config.alias },
		});
	},

	parse(raw, { config, date }) {
		const groups = parseWith(responseSchema, raw, "teeitup");
		const bookingUrl = `https://${config.alias}.book.${config.domain}/?course=${config.facilityId}&date=${date}&max=999999`;
		const teeTimes: ParsedTeeTime[] = [];

		for (const group of groups) {
			for (const entry of group.teetimes) {
				// One tee time can offer both 9- and 18-hole rates: emit one row per hole count.
				for (const [holes, rates] of groupBy(entry.rates, (r) => toHoles(r.holes))) {
					const players = rates.flatMap((r) => r.allowedPlayers).filter((n) => n > 0);
					if (players.length === 0) continue;

					teeTimes.push({
						startsAt: new Date(entry.teetime),
						holes,
						minPlayers: Math.min(...players),
						maxPlayers: Math.max(...players),
						priceCents: pickPrice(rates),
						bookingUrl,
					});
				}
			}
		}
		return teeTimes;
	},
});

/** Matches the current app: prefer the riding (cart) rate, fall back to walking. */
function pickPrice(rates: Rate[]): number | null {
	const cart = rates.map((r) => r.greenFeeCart).filter((p): p is number => p != null);
	if (cart.length) return Math.min(...cart);
	const walking = rates.map((r) => r.greenFeeWalking).filter((p): p is number => p != null);
	return walking.length ? Math.min(...walking) : null;
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
	const map = new Map<K, T[]>();
	for (const item of items) {
		const k = key(item);
		map.set(k, [...(map.get(k) ?? []), item]);
	}
	return map;
}
