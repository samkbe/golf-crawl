import { describe, expect, it } from "vitest";
import { detectBooking } from "./detect";
import { completeDetection } from "./resolve";

const api = (byAlias: Record<string, unknown>) =>
	(async (_url: string | URL | Request, init?: RequestInit) => {
		const alias = new Headers(init?.headers).get("x-be-alias")!;
		return alias in byAlias ? Response.json(byAlias[alias]) : Response.json([{}], { status: 404 });
	}) as typeof fetch;

describe("completeDetection (TeeItUp)", () => {
	it("fills a missing facility ID when the alias has one course", async () => {
		const { detection } = await completeDetection(detectBooking("https://wolfdancer-golf-club.book.teeitup.com/")!, api({ "wolfdancer-golf-club": [{ id: 2007, name: "Lost Pines Golf Club" }] }));
		expect(detection).toMatchObject({ config: { alias: "wolfdancer-golf-club", facilityId: "2007" }, missing: [] });
	});

	it("lists the courses when there are several, and flags dead aliases and wrong IDs", async () => {
		const fetchImpl = api({ two: [{ id: 1, name: "North" }, { id: 2, name: "South" }], one: [{ id: 5, name: "Only" }] });
		expect((await completeDetection(detectBooking("https://two.book.teeitup.com/")!, fetchImpl)).note).toBe("several TeeItUp courses: 1 North; 2 South");
		expect((await completeDetection(detectBooking("https://gone.book.teeitup.com/?course=2007")!, fetchImpl)).note).toContain("has no alias gone");
		expect((await completeDetection(detectBooking("https://one.book.teeitup.com/?course=9")!, fetchImpl)).note).toContain("isn't this alias's");
	});
});
