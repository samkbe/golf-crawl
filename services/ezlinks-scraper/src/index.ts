import { serve } from "@hono/node-server";
import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { z } from "zod";
import { scrapeEzLinks } from "./scrape.js";
import { scrapeChronoGolf } from "./scrapeChronoGolf.js";
import { scrapeGolfAtx } from "./scrapeGolfAtx.js";

const app = new Hono();

const ScrapeRequestSchema = z.object({
	date: z.string(),
	facilityUrl: z.string().url(),
	facilityId: z.number(),
	courseName: z.string(),
	bookingLink: z.string().url().optional(),
});

const ChronoScrapeRequestSchema = z.object({
	date: z.string(),
	clubId: z.string(),
	courseId: z.string(),
	affiliationTypeId: z.string(),
	courseName: z.string(),
	bookingLink: z.string().url().optional(),
});

const GolfAtxRequestSchema = z.object({ date: z.iso.date() });

const requireApiKey: MiddlewareHandler = async (c, next) => {
	const apiKey = c.req.header("Authorization")?.replace("Bearer ", "");
	if (!apiKey || apiKey !== process.env.API_KEY) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	await next();
};

/**
 * Tells callers what kind of failure this was, so the worker can record "blocked"
 * (Cloudflare, proxy) separately from "schema" (the vendor changed its API).
 * Matched by class name because each scraper defines its own error classes.
 */
function classifyError(error: unknown): { kind: "blocked" | "schema" | "timeout" | "http"; status: 502 | 503 | 504 } {
	const name = error instanceof Error ? error.name : "";
	const message = error instanceof Error ? error.message.toLowerCase() : "";
	if (name === "SchemaChangedError") return { kind: "schema", status: 502 };
	if (name === "BlockedError") return { kind: "blocked", status: 503 };
	if (name === "TimeoutError" || message.includes("timeout") || message.includes("timed out")) {
		return { kind: "timeout", status: 504 };
	}
	return { kind: "http", status: 502 };
}

app.get("/health", (c) => c.json({ status: "ok" }));

app.use("/scrape", requireApiKey);
app.use("/scrape-chronogolf", requireApiKey);
app.use("/scrape-golfatx", requireApiKey);

app.post("/scrape", async (c) => {
	const body = await c.req.json();
	const parsed = ScrapeRequestSchema.safeParse(body);

	if (!parsed.success) {
		return c.json({ error: "Invalid request", details: parsed.error.flatten() }, 400);
	}

	const { date, facilityUrl, facilityId, courseName, bookingLink } = parsed.data;

	try {
		const teeTimes = await scrapeEzLinks(date, facilityUrl, facilityId, courseName, bookingLink);
		return c.json({ teeTimes });
	} catch (error) {
		const { kind, status } = classifyError(error);
		const message = error instanceof Error ? error.message : "Unknown error";
		console.error(`Scrape failed for ${courseName} (${kind}):`, message);
		return c.json({ error: "Scrape failed", message, kind }, status);
	}
});

app.post("/scrape-chronogolf", async (c) => {
	const body = await c.req.json();
	const parsed = ChronoScrapeRequestSchema.safeParse(body);

	if (!parsed.success) {
		return c.json({ error: "Invalid request", details: parsed.error.flatten() }, 400);
	}

	const { date, clubId, courseId, affiliationTypeId, courseName, bookingLink } = parsed.data;

	try {
		const teeTimes = await scrapeChronoGolf(
			date,
			clubId,
			courseId,
			affiliationTypeId,
			courseName,
			bookingLink
		);
		return c.json({ teeTimes });
	} catch (error) {
		const { kind, status } = classifyError(error);
		const message = error instanceof Error ? error.message : "Unknown error";
		console.error(`ChronoGolf scrape failed for ${courseName} (${kind}):`, message);
		return c.json({ error: "Scrape failed", message, kind }, status);
	}
});

app.post("/scrape-golfatx", async (c) => {
	const parsed = GolfAtxRequestSchema.safeParse(await c.req.json().catch(() => null));
	if (!parsed.success) {
		return c.json({ error: "Invalid request", details: parsed.error.flatten() }, 400);
	}

	try {
		return c.json({ rows: await scrapeGolfAtx(parsed.data.date) });
	} catch (error) {
		const { kind, status } = classifyError(error);
		const message = error instanceof Error ? error.message : "Unknown error";
		console.error(`Golf ATX scrape failed (${kind}):`, message);
		return c.json({ error: "Scrape failed", message, kind }, status);
	}
});

process.on("unhandledRejection", (reason) => {
	console.error("Unhandled rejection:", reason);
});

const port = parseInt(process.env.PORT || "3001", 10);

serve({ fetch: app.fetch, port }, (info) => {
	console.log(`EzLinks scraper service running on port ${info.port}`);
});
