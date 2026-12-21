import puppeteer, { type Browser, type Page } from "puppeteer";
import { detectBooking, rankDetections, type Detection } from "./detect";

/**
 * The manual process in a real browser: open the course's site, click through links that
 * look like tee-time booking (two levels), and record every URL seen on the way: pages,
 * iframes, network requests and where redirects land. Booking widgets built by JavaScript
 * and old links that redirect to a new booking site show up here, unlike in plain HTML.
 */
export interface BrowseResult {
	/** Every URL seen, in the order seen. */
	urls: string[];
	/** Pages actually visited (after redirects). */
	visited: string[];
	detections: Detection[];
	error?: string;
}

const BOOKING_TEXT = /tee[\s-]?times?|book(?:\s+(?:a\s+)?tee|\s+now|\s+online|ing)?\b|reserv/i;
const SKIP_HREF = /^(mailto|tel|javascript|sms):|facebook|instagram|twitter|x\.com|youtube|google\.com\/maps|yelp|tripadvisor|\.pdf$/i;

async function bookingLinks(page: Page): Promise<string[]> {
	const links = await page.$$eval("a[href]", (anchors) =>
		anchors.map((a) => ({ href: (a as HTMLAnchorElement).href, text: `${a.textContent ?? ""} ${a.getAttribute("aria-label") ?? ""} ${a.getAttribute("title") ?? ""}` }))
	);
	const scored = links
		.filter((l) => /^https?:/.test(l.href) && !SKIP_HREF.test(l.href))
		.map((l) => {
			const text = l.text.replace(/\s+/g, " ").trim();
			const score = (detectBooking(l.href) ? 4 : 0) + (/tee[\s-]?time/i.test(text) ? 3 : 0) + (BOOKING_TEXT.test(text) ? 2 : 0) + (BOOKING_TEXT.test(l.href) ? 1 : 0);
			return { href: l.href.split("#")[0] === page.url().split("#")[0] ? "" : l.href, score };
		})
		.filter((l) => l.href && l.score > 0)
		.sort((a, b) => b.score - a.score);
	return [...new Set(scored.map((l) => l.href))].slice(0, 3);
}

async function visit(page: Page, url: string, timeoutMs: number) {
	await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
	// Let widgets load and make their API calls.
	await new Promise((r) => setTimeout(r, 3_500));
}

/**
 * One browser per course, killed after `budgetMs`: some sites hang Chrome (endless scripts,
 * dialogs), and that must not stall a run of hundreds of courses.
 */
export async function browseInFreshBrowser(website: string, { budgetMs = 120_000, headless = true } = {}): Promise<BrowseResult> {
	const browser = await puppeteer.launch({ headless, protocolTimeout: 45_000, args: ["--no-first-run", "--disable-notifications"] });
	let timer: NodeJS.Timeout | undefined;
	try {
		return await Promise.race([
			browseForBooking(browser, website),
			new Promise<BrowseResult>((resolve) => {
				timer = setTimeout(() => resolve({ urls: [], visited: [], detections: [], error: `gave up after ${budgetMs / 1000}s` }), budgetMs);
			}),
		]);
	} finally {
		clearTimeout(timer);
		const proc = browser.process();
		await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5_000))]).catch(() => {});
		proc?.kill("SIGKILL");
	}
}

export async function browseForBooking(browser: Browser, website: string, timeoutMs = 25_000): Promise<BrowseResult> {
	const page = await browser.newPage();
	page.on("dialog", (dialog) => void dialog.dismiss().catch(() => {}));
	const urls: string[] = [];
	const visited: string[] = [];
	const seen = (u: string) => {
		if (u && /^https?:/.test(u)) urls.push(u);
	};
	page.on("request", (req) => seen(req.url()));
	page.on("framenavigated", (frame) => seen(frame.url()));
	await page.setViewport({ width: 1366, height: 900 });

	let error: string | undefined;
	try {
		const start = /^https?:\/\//i.test(website) ? website : `https://${website}`;
		await visit(page, start, timeoutMs);
		visited.push(page.url());
		const level1 = await bookingLinks(page);
		for (const href of level1) seen(href);
		for (const href of level1) {
			if (detectBooking(href)?.missing.length === 0) continue; // The link itself says it all.
			try {
				await visit(page, href, timeoutMs);
				visited.push(page.url());
				const level2 = await bookingLinks(page);
				for (const h of level2) seen(h);
				const next = level2.find((h) => !detectBooking(h) && !visited.includes(h));
				if (next && !urls.some((u) => detectBooking(u)?.supported)) {
					await visit(page, next, timeoutMs);
					visited.push(page.url());
				}
			} catch {
				/* one broken link doesn't end the visit */
			}
			if (urls.some((u) => { const d = detectBooking(u); return d?.supported && d.missing.length === 0; })) break;
		}
		for (const frame of page.frames()) seen(frame.url());
	} catch (e) {
		error = e instanceof Error ? e.message.split("\n")[0] : String(e);
	} finally {
		await page.close().catch(() => {});
	}

	const byKey = new Map<string, Detection>();
	for (const u of urls) {
		const d = detectBooking(u);
		if (!d) continue;
		const key = `${d.vendor}|${JSON.stringify(d.config)}`;
		const prev = byKey.get(key);
		if (!prev || d.missing.length < prev.missing.length) byKey.set(key, d);
	}
	return { urls: [...new Set(urls)], visited, detections: rankDetections([...byKey.values()]), error };
}
