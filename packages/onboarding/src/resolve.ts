import { DEFAULT_USER_AGENT } from "@golf-crawl/core";
import type { Detection } from "./detect";

const TEEITUP_API = "https://phx-api-be-east-1b.kenna.io/facilities";

/** TeeItUp's facilities for a booking alias: [] when the alias doesn't exist (e.g. an old one that now redirects). */
export async function teeItUpFacilities(alias: string, fetchImpl: typeof fetch = fetch): Promise<Array<{ id: string; name: string }>> {
	const res = await fetchImpl(TEEITUP_API, {
		headers: { "x-be-alias": alias, "user-agent": DEFAULT_USER_AGENT },
		signal: AbortSignal.timeout(10_000),
	});
	if (res.status === 404) return [];
	if (!res.ok) throw new Error(`TeeItUp facilities HTTP ${res.status}`);
	const body: unknown = await res.json();
	return (Array.isArray(body) ? body : [body])
		.filter((f): f is { id: number | string; name?: string } => !!f && typeof f === "object" && "id" in f)
		.map((f) => ({ id: String(f.id), name: f.name ?? "" }));
}

/**
 * Fills in IDs a link didn't carry, where the vendor will tell us. Today: TeeItUp facility
 * IDs from the alias. Returns the detection, completed if it could be, with a note.
 */
export async function completeDetection(d: Detection, fetchImpl: typeof fetch = fetch): Promise<{ detection: Detection; note?: string }> {
	if (d.vendor !== "teeitup" || typeof d.config.alias !== "string") return { detection: d };
	let facilities: Array<{ id: string; name: string }>;
	try {
		facilities = await teeItUpFacilities(d.config.alias, fetchImpl);
	} catch (error) {
		return { detection: d, note: error instanceof Error ? error.message : String(error) };
	}
	if (facilities.length === 0) {
		return { detection: d, note: `TeeItUp has no alias ${d.config.alias} (old link?); find the current booking page` };
	}
	const listed = facilities.map((f) => `${f.id} ${f.name}`).join("; ");
	if (!d.missing.includes("facilityId")) {
		const known = facilities.some((f) => f.id === d.config.facilityId);
		return { detection: d, note: known ? undefined : `facility ${String(d.config.facilityId)} isn't this alias's (${listed})` };
	}
	if (facilities.length > 1) return { detection: d, note: `several TeeItUp courses: ${listed}` };
	return {
		detection: { ...d, config: { ...d.config, facilityId: facilities[0]!.id }, missing: d.missing.filter((m) => m !== "facilityId") },
		note: `facility from TeeItUp: ${listed}`,
	};
}
