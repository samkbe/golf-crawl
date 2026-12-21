import { getAdapter, VENDORS, type Vendor } from "@golf-crawl/core";

/**
 * What a booking link says about how a course takes tee times. `config` is as much of the
 * vendor adapter's config as the link carries; `missing` names the rest, which someone has
 * to find on the booking page before the course can be added.
 */
export interface Detection {
	/** One of our vendors, or the name of a booking system we have no scraper for. */
	vendor: string;
	/** We have a worker adapter for this vendor. */
	supported: boolean;
	config: Record<string, unknown>;
	missing: string[];
	bookingUrl: string;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Booking systems we recognize but can't scrape. Checked after the supported ones. */
const UNSUPPORTED: Array<[RegExp, string]> = [
	[/(^|\.)cps\.golf$/, "clubprophet"],
	[/(^|\.)golfwithaccess\.com$/, "golfwithaccess"],
	[/(^|\.)myvscloud\.com$/, "webtrac"],
	[/(^|\.)golfnow\.com$/, "golfnow"],
	[/(^|\.)teesnap\.net$/, "teesnap"],
	[/(^|\.)quick18\.com$/, "quick18"],
	[/(^|\.)tee-on\.com$/, "teeon"],
	[/(^|\.)membersports\.com$/, "membersports"],
	[/(^|\.)clubcaddie\.com$/, "clubcaddie"],
];

function result(vendor: string, config: Record<string, unknown>, missing: string[], url: URL): Detection {
	const known = (VENDORS as readonly string[]).includes(vendor);
	const supported = known && vendor !== "golfatx" && getAdapter(vendor as Vendor) !== undefined;
	return { vendor, supported, config, missing, bookingUrl: url.toString() };
}

/** Reads the vendor (and whatever config it can) from a booking URL. Undefined if unrecognized. */
export function detectBooking(link: string): Detection | undefined {
	let url: URL;
	try {
		url = new URL(link.trim());
	} catch {
		return undefined;
	}
	if (!/^https?:$/.test(url.protocol)) return undefined;
	const host = url.hostname.toLowerCase().replace(/^www\./, "");
	const full = url.pathname + url.search + url.hash;

	if (host === "foreupsoftware.com") {
		const m = full.match(/\/booking\/(\d+)(?:\/(\d+))?/);
		if (!m) return undefined;
		const config: Record<string, unknown> = { facilityId: m[1] };
		if (m[2]) config.scheduleId = m[2];
		return result("foreup", config, m[2] ? [] : ["scheduleId"], url);
	}

	const teeitup = host.match(/^([a-z0-9-]+)\.book\.(teeitup\.com|teeitup\.golf)$/);
	if (teeitup) {
		const config: Record<string, unknown> = { alias: teeitup[1] };
		if (teeitup[2] !== "teeitup.com") config.domain = teeitup[2];
		const course = (url.searchParams.get("course") ?? full.match(/[?&#]course=(\d+)/)?.[1])?.match(/^\d+/)?.[0];
		if (course) config.facilityId = course;
		return result("teeitup", config, course ? [] : ["facilityId"], url);
	}
	// Another TeeItUp page (e.g. a marketing or widget host): the vendor, but no IDs.
	if (/(^|\.)teeitup\.(com|golf)$/.test(host)) return result("teeitup", {}, ["alias", "facilityId"], url);

	if (host === "golfback.com" || host.endsWith(".golfback.com")) {
		const id = full.match(new RegExp(`courses?/(${UUID.source})`, "i"))?.[1];
		return id ? result("golfback", { courseId: id.toLowerCase() }, [], url) : undefined;
	}

	const ezlinks = host.match(/^([a-z0-9-]+)\.ezlinksgolf\.com$/);
	if (ezlinks) {
		// Clubs often run a separate member site (greyrockmem, kissingtreemem): not public booking.
		const members = /(mem|member|members)$/.test(ezlinks[1]!);
		return result("ezlinks", { facilityUrl: `https://${ezlinks[1]}.ezlinksgolf.com` }, members ? ["facilityId", "public site (this is a member portal)"] : ["facilityId"], url);
	}

	if (/^chronogolf\.(com|ca)$/.test(host)) {
		const club = full.match(/\/club\/([^/?#]+)/)?.[1];
		if (!club) return undefined;
		const config: Record<string, unknown> = {};
		const missing = ["affiliationTypeId"];
		if (/^\d+$/.test(club)) config.clubId = club;
		else missing.unshift("clubId");
		const course = full.match(/course_id=(\d+)/)?.[1];
		if (course) config.courseId = course;
		else missing.splice(missing.length - 1, 0, "courseId");
		return result("chronogolf", config, missing, url);
	}

	if (host === "txaustinweb.myvscloud.com") return result("golfatx", { site: "txaustinweb" }, [], url);

	if (host === "golfwithaccess.com") {
		const course = url.pathname.match(/\/course\/([^/]+)/)?.[1];
		return result("golfwithaccess", course ? { course } : {}, course ? [] : ["course"], url);
	}
	const prophet = host.match(/^([a-z0-9-]+)\.cps\.golf$/);
	if (prophet) return result("clubprophet", { site: `${prophet[1]}.cps.golf` }, [], url);

	for (const [pattern, vendor] of UNSUPPORTED) {
		if (pattern.test(host)) return result(vendor, {}, [], url);
	}
	return undefined;
}

/** Best first: supported and complete, then supported, then the rest. */
export function rankDetections(found: Detection[]): Detection[] {
	const score = (d: Detection) => (d.supported ? (d.missing.length === 0 ? 0 : 1) : 2);
	return [...found].sort((a, b) => score(a) - score(b));
}

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#x2F;/gi, "/").replace(/\\\//g, "/");

/** Every booking link in a page: anchors, iframes, scripts and URLs in inline JS or JSON. */
export function findBookingLinks(html: string, pageUrl: string): Detection[] {
	const candidates = new Set<string>();
	for (const m of html.matchAll(/https?:(?:\/|\\\/){2}[^\s"'<>()\\`]+(?:\\\/[^\s"'<>()\\`]*)*/g)) candidates.add(decode(m[0]));
	for (const m of html.matchAll(/(?:href|src)\s*=\s*["']([^"']+)["']/gi)) {
		try {
			candidates.add(new URL(decode(m[1]!), pageUrl).toString());
		} catch {
			/* not a URL */
		}
	}

	const seen = new Map<string, Detection>();
	for (const link of candidates) {
		const d = detectBooking(link);
		if (!d) continue;
		const key = `${d.vendor}|${JSON.stringify(d.config)}`;
		const prev = seen.get(key);
		// Keep the link that carries the most (e.g. teeitup with ?course=).
		if (!prev || d.missing.length < prev.missing.length) seen.set(key, d);
	}
	return rankDetections([...seen.values()]);
}

/** Same-site links that look like they lead to tee-time booking, to check one level deeper. */
export function bookingPageLinks(html: string, pageUrl: string, limit = 3): string[] {
	const base = new URL(pageUrl);
	const out = new Set<string>();
	for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
		const text = m[2]!.replace(/<[^>]+>/g, " ");
		if (!/tee[\s-]?times?|book|reserv/i.test(`${m[1]} ${text}`)) continue;
		try {
			const url = new URL(decode(m[1]!), base);
			if (url.hostname.replace(/^www\./, "") !== base.hostname.replace(/^www\./, "")) continue;
			url.hash = "";
			if (url.toString() !== base.toString()) out.add(url.toString());
		} catch {
			/* not a URL */
		}
		if (out.size >= limit) break;
	}
	return [...out];
}
