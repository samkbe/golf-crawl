import { describe, expect, it } from "vitest";
import { planDue, type PlanTarget } from "./plan";

const now = new Date("2026-12-11T18:00:00Z"); // Noon in Austin.
const target: PlanTarget = { id: "t1", vendor: "foreup", timezone: "America/Chicago", refreshProfile: "standard" };
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

describe("planDue", () => {
	it("schedules every date in the horizon for a never-scraped target, soonest first", () => {
		const due = planDue([target], new Map(), now);
		expect(due).toHaveLength(14);
		expect(due[0]).toEqual({ targetId: "t1", vendor: "foreup", localDate: "2026-12-11", dayOffset: 0 });
		expect(due.at(-1)?.localDate).toBe("2026-12-24");
	});

	it("skips pairs attempted within their tier's interval", () => {
		const attempts = new Map([
			["t1|2026-12-11", ago(10)], // today, 15 min tier: not due
			["t1|2026-12-12", ago(16)], // tomorrow, 15 min tier: due
			["t1|2026-12-13", ago(90)], // day 2, 2 h tier: not due
			["t1|2026-12-20", ago(120)], // day 9, 6 h tier: not due
		]);
		const dates = planDue([target], attempts, now).map((d) => d.localDate);
		expect(dates).not.toContain("2026-12-11");
		expect(dates).toContain("2026-12-12");
		expect(dates).not.toContain("2026-12-13");
		expect(dates).not.toContain("2026-12-20");
		expect(dates).toHaveLength(11);
	});

	it("allows cron jitter so a 15 minute interval does not slip to 16", () => {
		const attempts = new Map([["t1|2026-12-11", ago(14.5)]]);
		expect(planDue([target], attempts, now).map((d) => d.localDate)).toContain("2026-12-11");
	});

	it("uses longer intervals for expensive targets", () => {
		const expensive = { ...target, refreshProfile: "expensive" as const };
		const attempts = new Map([["t1|2026-12-11", ago(20)]]);
		expect(planDue([expensive], attempts, now).map((d) => d.localDate)).not.toContain("2026-12-11");
	});

	it("refreshes less often overnight in the course's time zone", () => {
		const night = new Date("2026-12-11T09:00:00Z"); // 3am in Austin.
		const before = (minutes: number) => new Date(night.getTime() - minutes * 60_000);
		const attempts = new Map([
			["t1|2026-12-11", before(30)], // today, 1 h overnight: not due
			["t1|2026-12-12", before(61)], // tomorrow: due
			["t1|2026-12-13", before(180)], // day 2, 4 h overnight: not due
		]);
		const dates = planDue([target], attempts, night).map((d) => d.localDate);
		expect(dates).not.toContain("2026-12-11");
		expect(dates).toContain("2026-12-12");
		expect(dates).not.toContain("2026-12-13");
		// The same attempts at noon: today and day 2 are due again.
		const noon = planDue([target], new Map([["t1|2026-12-11", ago(30)], ["t1|2026-12-13", ago(180)]]), now);
		expect(noon.map((d) => d.localDate)).toEqual(expect.arrayContaining(["2026-12-11", "2026-12-13"]));
	});

	it("ignores vendors without an adapter", () => {
		expect(planDue([{ ...target, vendor: "clubprophet" }], new Map(), now)).toEqual([]);
	});

	it("uses each target's own time zone for today", () => {
		// 05:30 UTC: Dec 12 in London, still Dec 11 in Austin.
		const early = new Date("2026-12-12T05:30:00Z");
		const london = { ...target, id: "t2", timezone: "Europe/London" };
		const due = planDue([target, london], new Map(), early);
		expect(due.find((d) => d.targetId === "t1")?.localDate).toBe("2026-12-11");
		expect(due.find((d) => d.targetId === "t2")?.localDate).toBe("2026-12-12");
	});
});
