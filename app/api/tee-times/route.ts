import type { Platform, TeeTimeStreamEvent } from "@/app/types";
import { liveScrapers, type LiveScraper } from "@/app/courses";
import { getCourseCatalog } from "@/app/lib/catalog";
import { captureError } from "@/app/lib/logger";
import { launchBrowser } from "@/app/scrape/browser";
import { getStoredTeeTimes } from "@/app/lib/stored-tee-times";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SAME_PLATFORM_DELAY_MS = 1500;

export async function POST(req: Request) {
	const body = await req.json().catch(() => null);
	const dateString: unknown = body?.date;
	const courseKeys: unknown = body?.courses;

	if (!dateString || typeof dateString !== "string") {
		return Response.json({ error: "Date is required" }, { status: 400 });
	}
	if (isNaN(new Date(dateString).getTime())) {
		return Response.json({ error: "Invalid date format" }, { status: 400 });
	}
	if (!Array.isArray(courseKeys) || courseKeys.length === 0) {
		return Response.json({ error: "Select at least one course" }, { status: 400 });
	}

	// Only listed (active) courses can be searched; unknown keys are ignored.
	let catalog: Awaited<ReturnType<typeof getCourseCatalog>>;
	try {
		catalog = await getCourseCatalog();
	} catch (error) {
		captureError(error, { scrapeDate: dateString, source: "catalog" }, "fatal");
		return Response.json({ error: "Couldn't load the course list. Please try again." }, { status: 503 });
	}
	const selectedCourses = catalog.filter((course) => courseKeys.includes(course.key));
	const titles = new Map(selectedCourses.map((course) => [course.key, course.title]));

	// Courses the worker keeps fresh in Postgres are served from there; the rest are scraped live.
	const scrapers = new Map(liveScrapers.map((scraper) => [scraper.key, scraper]));
	const stored = await getStoredTeeTimes(
		dateString,
		selectedCourses.map((course) => course.key),
		(key) => scrapers.has(key)
	);
	const needLive = selectedCourses.filter((course) => !stored.teeTimes.has(course.key) && !stored.unavailable.has(course.key));
	const coursesToScrape: LiveScraper[] = needLive.flatMap((course) => scrapers.get(course.key) ?? []);
	// Listed, nothing stored, and no way to fetch live: report it rather than leave it loading.
	const unreachable = needLive.filter((course) => !scrapers.has(course.key)).map((course) => course.key);

	// Groups courses by platform to avoid rate limits on the same domain
	const groups = new Map<Platform, typeof coursesToScrape>();
	for (const course of coursesToScrape) {
		const group = groups.get(course.platform) ?? [];
		group.push(course);
		groups.set(course.platform, group);
	}

	const encoder = new TextEncoder();

	const stream = new ReadableStream<Uint8Array>({
		async start(controller) {
			let closed = false;
			const send = (event: TeeTimeStreamEvent) => {
				if (closed || req.signal.aborted) return;
				try {
					controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
				} catch {
					closed = true;
				}
			};

			for (const [key, teeTimes] of stored.teeTimes) {
				send({ type: "course", key, status: "done", teeTimes });
			}
			for (const key of unreachable) send({ type: "course", key, status: "failed" });
			for (const key of stored.unavailable) send({ type: "course", key, status: "failed" });

			let browser: Awaited<ReturnType<typeof launchBrowser>> | undefined;
			try {
				if (coursesToScrape.length === 0) {
					send({ type: "complete" });
					return;
				}
				browser = await launchBrowser();
				const activeBrowser = browser;

				// Runs each platform group in parallel, but serialize within each group
				await Promise.allSettled(
					[...groups.values()].map(async (group) => {
						for (let i = 0; i < group.length; i++) {
							if (req.signal.aborted) return;
							const course = group[i];

							if (i > 0) {
								await new Promise((r) => setTimeout(r, SAME_PLATFORM_DELAY_MS));
							}

							try {
								const result =
									course.platform === "golfatx"
										? await course.fetchFunction(dateString, activeBrowser, course.key)
										: await course.fetchFunction(dateString, activeBrowser);
								const asOf = new Date();
								// Names come from the database, whatever a scraper calls the course.
								const courseName = titles.get(course.key) ?? course.key;
								const teeTimes = (result ?? []).map((t) => ({ ...t, courseName, asOf }));
								send({ type: "course", key: course.key, status: "done", teeTimes });
							} catch {
								send({ type: "course", key: course.key, status: "failed" });
							}
						}
					})
				);

				send({ type: "complete" });
			} catch (error) {
				captureError(error, { scrapeDate: dateString }, "fatal");
				send({ type: "fatal", error: "An unexpected error occurred. Please try again." });
			} finally {
				await browser?.close().catch(() => {});
				closed = true;
				try {
					controller.close();
				} catch {
					// Stream was already cancelled by the client
				}
			}
		},
	});

	return new Response(stream, {
		headers: {
			"Content-Type": "application/x-ndjson; charset=utf-8",
			"Cache-Control": "no-store",
		},
	});
}
