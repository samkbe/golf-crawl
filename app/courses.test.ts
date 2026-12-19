import { describe, expect, it } from "vitest";
import { seedTargets } from "@golf-crawl/db";
import { liveScrapers } from "@/app/courses";

describe("live scrapers", () => {
	const seeded = new Set(seedTargets.flatMap((t) => t.courses.map((c) => c.slug)));

	it("only cover courses that exist in the database seed, keyed by slug", () => {
		expect(liveScrapers.map((s) => s.key).filter((key) => !seeded.has(key))).toEqual([]);
	});

	it("have one entry per course", () => {
		const keys = liveScrapers.map((s) => s.key);
		expect(new Set(keys).size).toBe(keys.length);
	});
});
