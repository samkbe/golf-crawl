import { adapters } from "@golf-crawl/core";
import { describe, expect, it } from "vitest";
import { seedTargets } from "./seed-data";

describe("seed data", () => {
	it.each(seedTargets.map((t) => [t.courses[0]!.slug, t] as const))("%s config passes its adapter schema", (_, t) => {
		const result = adapters[t.vendor].configSchema.safeParse(t.config);
		expect(result.error).toBeUndefined();
	});

	it("uses unique course slugs", () => {
		const slugs = seedTargets.flatMap((t) => t.courses.map((c) => c.slug));
		expect(new Set(slugs).size).toBe(slugs.length);
	});

	it("uses valid IANA timezones", () => {
		for (const t of seedTargets) {
			expect(() => new Intl.DateTimeFormat("en-US", { timeZone: t.timezone })).not.toThrow();
		}
	});
});
