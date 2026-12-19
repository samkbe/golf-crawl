import { getAdapter } from "@golf-crawl/core";
import { describe, expect, it } from "vitest";
import { seedTargets } from "./seed-data";

describe("seed data", () => {
	it.each(seedTargets.map((t) => [t.courses[0]!.slug, t] as const))("%s config passes its adapter schema", (_, t) => {
		const adapter = getAdapter(t.vendor);
		if (!adapter) {
			// No worker adapter yet (Club Prophet, GolfWithAccess): must stay paused.
			expect(t.status).toBe("paused");
			return;
		}
		const result = adapter.configSchema.safeParse(t.config);
		expect(result.error).toBeUndefined();
	});

	it("places every course in Texas", () => {
		for (const c of seedTargets.flatMap((t) => t.courses)) {
			expect(c.lat, c.slug).toBeGreaterThan(25.8);
			expect(c.lat, c.slug).toBeLessThan(36.5);
			expect(c.lng, c.slug).toBeGreaterThan(-106.7);
			expect(c.lng, c.slug).toBeLessThan(-93.5);
		}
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
