import { describe, expect, it } from "vitest";
import { applyProbe, probeWebsite } from "./probe";
import { emptyRow } from "./progress";

const site = (pages: Record<string, string>) =>
	(async (input: string | URL | Request) => {
		const url = String(input);
		const html = pages[url];
		return html === undefined
			? new Response("missing", { status: 404 })
			: new Response(html, { headers: { "content-type": "text/html" } });
	}) as typeof fetch;

describe("probeWebsite", () => {
	it("follows a tee-times link from the home page to the booking widget", async () => {
		const fetchImpl = site({
			"https://club.example.com": `<a href="/tee-times">Book a Tee Time</a>`,
			"https://club.example.com/tee-times": `<iframe src="https://foreupsoftware.com/index.php/booking/5/6"></iframe>`,
		});
		const result = await probeWebsite("club.example.com", fetchImpl);
		expect(result.pages).toBe(2);
		const row = { ...emptyRow(), status: "todo" };
		expect(applyProbe(row, result)).toBe("found");
		expect(row).toMatchObject({ vendor: "foreup", vendor_config: '{"facilityId":"5","scheduleId":"6"}' });
	});

	it("leaves the row to research when there's no link or only a GolfNow ad", async () => {
		const none = { ...emptyRow(), status: "todo" };
		expect(applyProbe(none, await probeWebsite("https://a.example.com", site({ "https://a.example.com": "<p>Call us</p>" })))).toBe("todo");
		expect(none.note).toBe("probe: no booking link on 1 page(s)");

		const ad = { ...emptyRow(), status: "todo" };
		const html = `<a href="https://www.golfnow.com/tee-times/facility/1">deals</a>`;
		expect(applyProbe(ad, await probeWebsite("https://b.example.com", site({ "https://b.example.com": html })))).toBe("needs_research");

		const down = { ...emptyRow(), status: "todo" };
		expect(applyProbe(down, await probeWebsite("https://c.example.com", site({})))).toBe("todo");
		expect(down.note).toContain("unreachable (HTTP 404)");
	});
});
