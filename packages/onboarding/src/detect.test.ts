import { seedTargets } from "@golf-crawl/db";
import { describe, expect, it } from "vitest";
import { bookingPageLinks, detectBooking, findBookingLinks } from "./detect";

/** Booking links from the source list for courses already on the site, by slug. */
const LISTED = {
	averyRanch: "https://golfback.com/#/course/f06840ec-1229-4d06-b1d9-435573939990",
	harveyPenick: "https://harvey-penick-golf-campus.book.teeitup.golf/?course=1020",
	riverside: "https://foreupsoftware.com/index.php/booking/21469/7880#/teetimes",
	crystalFalls: "https://crystal-falls-golf-club-2.book.teeitup.com/?course=5741",
	shadowGlen: "https://shadowglen-golf-club.book.teeitup.com/?course=591",
	teravista: "https://golfback.com/#/course/609b3b52-0b5f-4cd5-a68b-9fdfcb7c6676",
	lions: "https://txaustinweb.myvscloud.com/webtrac/web/search.html?display=detail&module=GR",
	plumCreek: "https://foresightplumcreek.cps.golf/onlineresweb/search-teetime",
	kissingTree: "https://golfwithaccess.com/course/kissing-tree-golf-club/reserve-tee-time",
};
const seededConfig = (slug: string) => seedTargets.find((t) => t.courses.some((c) => c.slug === slug))!;

describe("detectBooking", () => {
	it.each(Object.entries(LISTED))("reads the same vendor and config the seed has for %s", (slug, url) => {
		const target = seededConfig(slug);
		const d = detectBooking(url)!;
		expect(d.vendor).toBe(target.vendor);
		expect(d.config).toEqual(target.config);
		expect(d.missing).toEqual([]);
	});

	it("knows which vendors we can scrape", () => {
		expect(detectBooking(LISTED.riverside)?.supported).toBe(true);
		expect(detectBooking(LISTED.lions)?.supported).toBe(false); // site-specific, not reusable
		expect(detectBooking(LISTED.plumCreek)?.supported).toBe(false);
		expect(detectBooking("https://www.golfnow.com/tee-times/facility/1234")).toMatchObject({ vendor: "golfnow", supported: false });
	});

	it("says what a partial link is missing", () => {
		expect(detectBooking("https://greyrockpp.ezlinksgolf.com/")).toMatchObject({
			vendor: "ezlinks",
			config: { facilityUrl: "https://greyrockpp.ezlinksgolf.com" },
			missing: ["facilityId"],
		});
		expect(
			detectBooking("https://www.chronogolf.com/club/13600/widget?medium=widget&source=club#?course_id=15579&nb_holes=18")
		).toMatchObject({ vendor: "chronogolf", config: { clubId: "13600", courseId: "15579" }, missing: ["affiliationTypeId"] });
		expect(detectBooking("https://www.chronogolf.com/club/some-club")?.missing).toEqual(["clubId", "courseId", "affiliationTypeId"]);
		expect(detectBooking("https://foreupsoftware.com/index.php/booking/21469")?.missing).toEqual(["scheduleId"]);
		expect(detectBooking("https://some-club.book.teeitup.com/")?.missing).toEqual(["facilityId"]);
		expect(detectBooking("https://www.teeitup.com/")).toMatchObject({ vendor: "teeitup", missing: ["alias", "facilityId"] });
	});

	it("flags member-only EzLinks sites", () => {
		expect(detectBooking("https://greyrockmem.ezlinksgolf.com/")?.missing).toContain("public site (this is a member portal)");
		expect(detectBooking("https://greyrockpp.ezlinksgolf.com/")?.missing).toEqual(["facilityId"]);
	});

	it("ignores everything else", () => {
		expect(detectBooking("https://example.com/tee-times")).toBeUndefined();
		expect(detectBooking("mailto:pro@example.com")).toBeUndefined();
		expect(detectBooking("not a url")).toBeUndefined();
	});
});

describe("findBookingLinks", () => {
	it("finds links in anchors, iframes and escaped JSON, complete supported ones first", () => {
		const html = `
			<a href="https://www.golfnow.com/tee-times/facility/99">Hot deals</a>
			<iframe src="https://foreupsoftware.com/index.php/booking/111/222#/teetimes"></iframe>
			<script>var cfg = {"book":"https:\\/\\/my-club.book.teeitup.com\\/?course=77&amp;x=1"}</script>
			<a href="/contact">Contact</a>`;
		const found = findBookingLinks(html, "https://club.example.com/");
		expect(found.map((d) => d.vendor)).toEqual(["foreup", "teeitup", "golfnow"]);
		expect(found[1]!.config).toEqual({ alias: "my-club", facilityId: "77" });
	});

	it("keeps the most complete of several links to the same booking site", () => {
		const html = `<a href="https://my-club.book.teeitup.com/">Book</a><a href="https://my-club.book.teeitup.com/?course=77">18 holes</a>`;
		const found = findBookingLinks(html, "https://club.example.com/");
		expect(found.filter((d) => d.vendor === "teeitup")).toHaveLength(2); // different configs
		expect(found[0]!.missing).toEqual([]);
	});

	it("picks same-site pages that look like booking pages", () => {
		const html = `<a href="/tee-times">Tee Times</a><a href="/about">About</a><a href="https://other.com/book">Book</a>
			<a href="/golf/reservations"><span>Reserve</span></a>`;
		expect(bookingPageLinks(html, "https://www.club.example.com/")).toEqual([
			"https://www.club.example.com/tee-times",
			"https://www.club.example.com/golf/reservations",
		]);
	});
});
