import { describe, expect, it, vi } from "vitest";
import { runScrape } from "./runner";
import { foreup, golfback, teeitup } from "./vendors";
import foreupRiverside from "./vendors/__fixtures__/foreup-riverside.json";

const input = {
	config: { facilityId: "21469", scheduleId: "7880" },
	date: "2026-12-13",
	timezone: "America/Chicago",
};
const noSleep = async () => {};

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("runScrape", () => {
	it("returns parsed tee times on success", async () => {
		const fetch = vi.fn(async () => json(foreupRiverside));
		const result = await runScrape(foreup, input, { fetch, sleep: noSleep });
		expect(result.attempts).toBe(1);
		expect(result.teeTimes.length).toBe(foreupRiverside.length);
	});

	it("retries a blocked response, then succeeds", async () => {
		const fetch = vi
			.fn<typeof globalThis.fetch>()
			.mockResolvedValueOnce(new Response("<!DOCTYPE html><title>Just a moment</title>", { status: 403 }))
			.mockResolvedValueOnce(json(foreupRiverside));
		const sleep = vi.fn(noSleep);
		const result = await runScrape(foreup, input, { fetch, sleep, baseBackoffMs: 100 });
		expect(result.attempts).toBe(2);
		expect(sleep).toHaveBeenCalledWith(100);
	});

	it("gives up after maxAttempts with the last error", async () => {
		const fetch = vi.fn(async () => new Response("", { status: 500 }));
		await expect(runScrape(foreup, input, { fetch, sleep: noSleep, maxAttempts: 3 })).rejects.toMatchObject({
			kind: "http",
			status: 500,
			attempts: 3,
		});
		expect(fetch).toHaveBeenCalledTimes(3);
	});

	it("does not retry schema errors", async () => {
		const fetch = vi.fn(async () => json({ unexpected: true }));
		await expect(runScrape(foreup, input, { fetch, sleep: noSleep })).rejects.toMatchObject({
			kind: "schema",
			attempts: 1,
		});
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it("rejects invalid config without making a request", async () => {
		const fetch = vi.fn();
		await expect(
			runScrape(foreup, { ...input, config: { scheduleId: "7880" } }, { fetch, sleep: noSleep })
		).rejects.toMatchObject({ kind: "config", attempts: 0 });
		expect(fetch).not.toHaveBeenCalled();
	});

	it("classifies an aborted request as a timeout", async () => {
		const fetch = vi.fn(async () => {
			throw new DOMException("The operation timed out.", "TimeoutError");
		});
		await expect(runScrape(foreup, input, { fetch, sleep: noSleep, maxAttempts: 1 })).rejects.toMatchObject({
			kind: "timeout",
		});
	});

	it("treats GolfBack's empty 200 response as blocked", async () => {
		const fetch = vi.fn(async () => new Response("", { status: 200 }));
		await expect(
			runScrape(
				golfback,
				{ config: { courseId: "609b3b52-0b5f-4cd5-a68b-9fdfcb7c6676" }, date: "2026-12-13", timezone: "America/Chicago" },
				{ fetch, sleep: noSleep, maxAttempts: 1 }
			)
		).rejects.toMatchObject({ kind: "blocked" });
	});
});

describe("adapter requests", () => {
	it("builds the ForeUp query with booking class and MM-DD-YYYY date", async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => json([]));
		await runScrape(foreup, { ...input, config: { ...input.config, bookingClass: "6283" } }, { fetch });
		const url = new URL(fetch.mock.calls[0]![0] as string);
		expect(url.searchParams.get("date")).toBe("12-13-2026");
		expect(url.searchParams.get("booking_class")).toBe("6283");
		expect(url.searchParams.get("schedule_id")).toBe("7880");
	});

	it("sends the TeeItUp alias header", async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => json([]));
		await runScrape(
			teeitup,
			{ config: { alias: "shadowglen-golf-club", facilityId: "591" }, date: "2026-12-13", timezone: "America/Chicago" },
			{ fetch }
		);
		const [url, init] = fetch.mock.calls[0]!;
		expect(url).toBe("https://phx-api-be-east-1b.kenna.io/v2/tee-times?date=2026-12-13&facilityIds=591");
		expect((init?.headers as Record<string, string>)["x-be-alias"]).toBe("shadowglen-golf-club");
	});

	it("POSTs to GolfBack with a user agent", async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => json({ data: [] }));
		await runScrape(
			golfback,
			{ config: { courseId: "609b3b52-0b5f-4cd5-a68b-9fdfcb7c6676" }, date: "2026-12-13", timezone: "America/Chicago" },
			{ fetch }
		);
		const [, init] = fetch.mock.calls[0]!;
		expect(init?.method).toBe("POST");
		expect((init?.headers as Record<string, string>)["user-agent"]).toMatch(/Mozilla/);
	});
});
