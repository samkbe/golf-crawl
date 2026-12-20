import { DEFAULT_USER_AGENT } from "@golf-crawl/core";
import { bookingPageLinks, findBookingLinks, rankDetections, type Detection } from "./detect";
import { update, type ProgressRow } from "./progress";
import { completeDetection } from "./resolve";

export interface ProbeResult {
	pages: number;
	detections: Detection[];
	/** What vendor lookups added or found wrong. */
	notes?: string[];
	error?: string;
}

async function getPage(fetchImpl: typeof fetch, url: string, timeoutMs: number): Promise<{ html: string; url: string }> {
	const res = await fetchImpl(url, {
		headers: { "user-agent": DEFAULT_USER_AGENT, accept: "text/html,*/*;q=0.8", "accept-language": "en-US,en;q=0.9" },
		redirect: "follow",
		signal: AbortSignal.timeout(timeoutMs),
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const type = res.headers.get("content-type") ?? "";
	if (type && !/html|text/i.test(type)) throw new Error(`not a web page (${type})`);
	return { html: (await res.text()).slice(0, 2_000_000), url: res.url || url };
}

/**
 * Looks for booking links on a course's website: the home page, then up to three of its own
 * pages that look like tee-time pages. No agent involved; it only reads links.
 */
export async function probeWebsite(website: string, fetchImpl: typeof fetch = fetch, timeoutMs = 12_000): Promise<ProbeResult> {
	const start = /^https?:\/\//i.test(website) ? website : `https://${website}`;
	let home: { html: string; url: string };
	try {
		home = await getPage(fetchImpl, start, timeoutMs);
	} catch (error) {
		return { pages: 0, detections: [], error: error instanceof Error ? error.message : String(error) };
	}

	const found = findBookingLinks(home.html, home.url);
	let pages = 1;
	if (!found.some((d) => d.supported && d.missing.length === 0)) {
		for (const link of bookingPageLinks(home.html, home.url)) {
			try {
				const page = await getPage(fetchImpl, link, timeoutMs);
				pages++;
				found.push(...findBookingLinks(page.html, page.url));
			} catch {
				/* a broken subpage doesn't fail the probe */
			}
		}
	}

	const unique = [...new Map(found.map((d) => [`${d.vendor}|${JSON.stringify(d.config)}`, d])).values()];
	const notes: string[] = [];
	const completed = await Promise.all(
		unique.map(async (d) => {
			const { detection, note } = await completeDetection(d, fetchImpl);
			if (note) notes.push(note);
			// An alias TeeItUp doesn't know is a dead link, not a lead.
			return note?.includes("has no alias") ? { ...detection, missing: [...detection.missing, "alias"] } : detection;
		})
	);
	return { pages, detections: rankDetections(completed), notes };
}

/** Writes a probe result into a `todo` row. Returns the row's new status. */
export function applyProbe(row: ProgressRow, result: ProbeResult, now = new Date()): string {
	if (result.error) {
		update(row, { note: `probe: website unreachable (${result.error})` }, now);
		return row.status;
	}
	const [best, ...rest] = result.detections;
	if (!best) {
		update(row, { note: `probe: no booking link on ${result.pages} page(s)` }, now);
		return row.status;
	}
	const others = rest.length ? `; also saw ${rest.map((d) => d.vendor).join(", ")}` : "";
	// GolfNow links are often just ads on a course's site, so they need a person (or agent) to confirm.
	const status = best.supported
		? best.missing.length === 0
			? "found"
			: "needs_research"
		: best.vendor === "golfnow"
			? "needs_research"
			: "unsupported";
	update(
		row,
		{
			status,
			vendor: best.vendor,
			vendor_config: JSON.stringify(best.config),
			booking_url: best.bookingUrl,
			note: `probe: ${best.missing.length ? `missing ${best.missing.join(", ")}` : "link has every ID"}${others}${
				result.notes?.length ? `; ${result.notes.join("; ")}` : ""
			}`,
		},
		now
	);
	return status;
}

/** Runs `fn` over `items` with at most `limit` in flight. */
export async function mapLimit<T>(items: T[], limit: number, fn: (item: T, index: number) => Promise<void>) {
	let next = 0;
	const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
		while (next < items.length) {
			const i = next++;
			await fn(items[i]!, i);
		}
	});
	await Promise.all(workers);
}
