import { z } from "zod";
import { ScrapeError, type ScrapeErrorKind } from "../errors";
import { isAbort, type ScrapeContext } from "../http";
import type { ParsedTeeTime, Vendor } from "../types";
import { dollarsToCents, parseWith } from "./parse-helpers";

/**
 * Browser vendors don't call the vendor directly. They POST to our browser service
 * (services/ezlinks-scraper on Railway), which drives Chromium through the proxy and
 * returns tee times. To the worker this is just another adapter.
 */
export async function callBrowserService(
	ctx: ScrapeContext,
	vendor: Vendor,
	path: string,
	body: Record<string, unknown>
): Promise<unknown> {
	const service = ctx.browserService;
	if (!service) {
		throw new ScrapeError("config", vendor, "Browser service is not configured (BROWSER_SERVICE_URL / _API_KEY)");
	}

	let res: Response;
	try {
		res = await ctx.fetch(new URL(path, service.url), {
			method: "POST",
			headers: { "content-type": "application/json", authorization: `Bearer ${service.apiKey}` },
			body: JSON.stringify(body),
			signal: ctx.signal,
		});
	} catch (error) {
		if (isAbort(error)) throw new ScrapeError("timeout", vendor, "Browser service timed out", { cause: error });
		throw new ScrapeError("http", vendor, "Browser service unreachable", { cause: error });
	}

	const text = await res.text();
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch (error) {
		throw new ScrapeError(res.ok ? "schema" : "http", vendor, "Browser service returned non-JSON", {
			status: res.status,
			cause: text.slice(0, 500),
		});
	}
	if (res.ok) return json;

	const failure = serviceErrorSchema.safeParse(json);
	const message = failure.success ? (failure.data.message ?? failure.data.error) : `Browser service returned ${res.status}`;
	throw new ScrapeError(errorKind(res.status, failure.data?.kind), vendor, message, { status: res.status });
}

const serviceErrorSchema = z.object({
	error: z.string(),
	message: z.string().optional(),
	kind: z.enum(["blocked", "http", "timeout", "schema", "config"]).optional(),
});

function errorKind(status: number, reported: ScrapeErrorKind | undefined): ScrapeErrorKind {
	if (reported) return reported;
	// Our own API key or request body is wrong: retrying won't help.
	if (status === 400 || status === 401) return "config";
	return "http";
}

const serviceResponseSchema = z.object({
	teeTimes: z.array(
		z.object({
			date: z.iso.datetime({ offset: true }),
			openSlots: z.string().regex(/^\d+$/),
			price: z.number().nullable().optional(),
			bookingLink: z.string().optional(),
		})
	),
});

/** The service already converts to UTC ISO timestamps and dollars. */
export function parseServiceTeeTimes(raw: unknown, vendor: Vendor, bookingUrl: string): ParsedTeeTime[] {
	const { teeTimes } = parseWith(serviceResponseSchema, raw, vendor);
	return teeTimes
		.map((t) => ({ ...t, spots: Number(t.openSlots) }))
		.filter((t) => t.spots > 0)
		.map(
			(t): ParsedTeeTime => ({
				startsAt: new Date(t.date),
				holes: null,
				minPlayers: 1,
				maxPlayers: t.spots,
				priceCents: dollarsToCents(t.price),
				bookingUrl: t.bookingLink ?? bookingUrl,
			})
		);
}
