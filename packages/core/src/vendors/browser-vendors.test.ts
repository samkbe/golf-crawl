import { describe, expect, it, vi } from "vitest";
import { runScrape } from "../runner";
import chronoForestCreek from "./__fixtures__/chronogolf-forestcreek.json";
import ezlinksBlocked from "./__fixtures__/ezlinks-blocked.json";
import golfAtxRows from "./__fixtures__/golfatx-2026-12-18.json";
import { chronogolf } from "./chronogolf";
import { ezlinks } from "./ezlinks";
import { golfatx } from "./golfatx";

const DATE = "2026-12-14";
const TZ = "America/Chicago";
const browserService = { url: "https://browser.example.test", apiKey: "test-key" };
const forestCreek = { clubId: "13600", courseId: "15579", affiliationTypeId: "139028" };
const starRanch = { facilityUrl: "https://starranchgolf.ezlinksgolf.com/", facilityId: 1682 };

function serviceFetch(body: unknown, status = 200) {
	return vi.fn<typeof globalThis.fetch>(async () => new Response(JSON.stringify(body), { status }));
}

describe("chronogolf adapter (via browser service)", () => {
	it("POSTs to the service with the API key and course IDs", async () => {
		const fetch = serviceFetch(chronoForestCreek);
		await runScrape(chronogolf, { config: forestCreek, date: DATE, timezone: TZ }, { fetch, browserService });

		const [url, init] = fetch.mock.calls[0]!;
		expect(String(url)).toBe("https://browser.example.test/scrape-chronogolf");
		expect(init?.method).toBe("POST");
		expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-key");
		expect(JSON.parse(String(init?.body))).toMatchObject({ date: DATE, ...forestCreek });
	});

	it("turns service tee times into the standard shape", async () => {
		const { teeTimes } = await runScrape(
			chronogolf,
			{ config: forestCreek, date: DATE, timezone: TZ },
			{ fetch: serviceFetch(chronoForestCreek), browserService }
		);
		expect(teeTimes).toHaveLength(8);
		expect(teeTimes[0]).toEqual({
			startsAt: new Date("2026-12-14T13:40:00Z"), // 7:40 am Central
			holes: null,
			minPlayers: 1,
			maxPlayers: 4,
			priceCents: 6600,
			bookingUrl: chronoForestCreek.teeTimes[0]!.bookingLink,
		});
	});
});

describe("ezlinks adapter (via browser service)", () => {
	it("normalizes the facility URL and builds the booking link", async () => {
		const fetch = serviceFetch({ teeTimes: [{ date: "2026-12-14T15:00:00.000Z", openSlots: "2", price: 49 }] });
		const { teeTimes } = await runScrape(
			ezlinks,
			{ config: starRanch, date: DATE, timezone: TZ },
			{ fetch, browserService }
		);
		expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toMatchObject({
			facilityUrl: "https://starranchgolf.ezlinksgolf.com",
			facilityId: 1682,
		});
		expect(teeTimes[0]).toMatchObject({
			maxPlayers: 2,
			priceCents: 4900,
			bookingUrl: "https://starranchgolf.ezlinksgolf.com/index.html#/search",
		});
	});

	it("drops tee times with no open spots", async () => {
		const fetch = serviceFetch({ teeTimes: [{ date: "2026-12-14T15:00:00.000Z", openSlots: "0", price: 49 }] });
		const { teeTimes } = await runScrape(ezlinks, { config: starRanch, date: DATE, timezone: TZ }, { fetch, browserService });
		expect(teeTimes).toEqual([]);
	});
});

describe("golfatx adapter (via browser service)", () => {
	const run = (body: unknown) => {
		const fetch = serviceFetch(body);
		const input = { config: { site: "txaustinweb" }, date: "2026-12-18", timezone: TZ };
		return { fetch, result: runScrape(golfatx, input, { fetch, browserService, maxAttempts: 1 }) };
	};
	const row = { course: "Lions Municipal Golf Course", date: "12/18/2026", time: "12:05 pm", openSlots: "2" };

	it("splits one scrape into the four courses", async () => {
		const { fetch, result } = run(golfAtxRows);
		const { teeTimes, offDate } = await result;
		expect(String(fetch.mock.calls[0]![0])).toBe("https://browser.example.test/scrape-golfatx");
		expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toEqual({ date: "2026-12-18" });
		expect(teeTimes).toHaveLength(golfAtxRows.rows.length);
		expect(offDate).toBe(0);
		expect(new Set(teeTimes.map((t) => t.courseKey))).toEqual(
			new Set(["lions", "jimmyClay", "royKizer", "morrisWilliams"])
		);
	});

	it("converts local 12-hour times", async () => {
		const times = ["12:05 pm", "3:10 pm", "7:00 am"].map((time) => ({ ...row, time }));
		const { teeTimes } = await run({ rows: times }).result;
		expect(teeTimes.map((t) => t.startsAt.toISOString())).toEqual([
			"2026-12-18T18:05:00.000Z",
			"2026-12-18T21:10:00.000Z",
			"2026-12-18T13:00:00.000Z",
		]);
		expect(teeTimes[0]).toMatchObject({ courseKey: "lions", holes: 18, minPlayers: 1, maxPlayers: 2 });
	});

	it("accepts a day with nothing open and drops full tee times", async () => {
		expect((await run({ rows: [] }).result).teeTimes).toEqual([]);
		expect((await run({ rows: [{ ...row, openSlots: "0" }] }).result).teeTimes).toEqual([]);
	});

	it("fails on an unknown course instead of dropping it", async () => {
		await expect(run({ rows: [{ ...row, course: "Lions Golf" }] }).result).rejects.toMatchObject({ kind: "schema" });
	});
});

describe("browser service errors", () => {
	const run = (fetch: typeof globalThis.fetch, options = {}) =>
		runScrape(
			ezlinks,
			{ config: starRanch, date: DATE, timezone: TZ },
			{ fetch, browserService, maxAttempts: 1, ...options }
		);

	it("uses the kind the service reports", async () => {
		await expect(run(serviceFetch({ ...ezlinksBlocked, kind: "blocked" }, 503))).rejects.toMatchObject({
			kind: "blocked",
			message: expect.stringContaining("Cloudflare block"),
		});
		await expect(run(serviceFetch({ error: "Scrape failed", message: "x", kind: "schema" }, 502))).rejects.toMatchObject({
			kind: "schema",
		});
	});

	it("treats an unclassified 500 (older service versions) as a retryable http error", async () => {
		await expect(run(serviceFetch(ezlinksBlocked, 500))).rejects.toMatchObject({ kind: "http", status: 500 });
	});

	it("treats a rejected API key as a config error", async () => {
		await expect(run(serviceFetch({ error: "Unauthorized" }, 401))).rejects.toMatchObject({ kind: "config" });
	});

	it("is a config error when the service isn't configured, without making a request", async () => {
		const fetch = serviceFetch(chronoForestCreek);
		await expect(run(fetch, { browserService: undefined })).rejects.toMatchObject({ kind: "config" });
		expect(fetch).not.toHaveBeenCalled();
	});

	it("rejects malformed tee times as a schema error", async () => {
		await expect(run(serviceFetch({ teeTimes: [{ date: "tomorrow", openSlots: "2" }] }))).rejects.toMatchObject({
			kind: "schema",
		});
	});
});
