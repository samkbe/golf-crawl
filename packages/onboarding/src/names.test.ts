import { describe, expect, it } from "vitest";
import { displayName, texasTimezone, toSlug, uniqueSlug } from "./names";

describe("course names", () => {
	it.each([
		["Avery Ranch Golf Club", "Avery Ranch"],
		["The Golf Club at Star Ranch", "Star Ranch"],
		["Double J Ranch Golf Club (formerly Quicksand at Woodcreek)", "Double J Ranch"],
		["Escondido Golf & Lake Club", "Escondido"],
		["Cedar Creek Golf & Country Club", "Cedar Creek"],
		["Cooper's Golf Park", "Cooper's"],
		["Harvey Penick Golf Campus", "Harvey Penick Golf Campus"],
		["Golf Club", "Golf Club"],
	])("%s → %s", (name, short) => expect(displayName(name)).toBe(short));

	it("makes camelCase slugs like the existing ones", () => {
		expect(toSlug("Star Ranch")).toBe("starRanch");
		expect(toSlug("Cooper's")).toBe("coopers");
		expect(toSlug("Z Boaz")).toBe("zBoaz");
		expect(toSlug("Pecan Valley & Más")).toBe("pecanValleyAndMas");
	});

	it("adds the city, then a number, when a slug is taken", () => {
		const taken = new Set(["mesquite"]);
		expect(uniqueSlug("Mesquite", "Three Rivers", taken)).toBe("mesquiteThreeRivers");
		expect(uniqueSlug("Mesquite", "Three Rivers", taken)).toBe("mesquite2");
		expect(taken.has("mesquite2")).toBe(true);
	});

	it("puts El Paso on Mountain time", () => {
		expect(texasTimezone("El Paso")).toBe("America/Denver");
		expect(texasTimezone("Travis")).toBe("America/Chicago");
	});
});
