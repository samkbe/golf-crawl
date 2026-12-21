/**
 * Google Places Text Search (New): the "type the course name into Google Maps" step.
 * Asking for websiteUri bills the Enterprise SKU (1,000 free a month, then about $35 per 1,000).
 * Google's terms let us keep the place ID; the website is used to research the course, not stored.
 */
const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
const FIELDS = ["places.id", "places.displayName", "places.websiteUri", "places.businessStatus", "places.types", "places.location"];

export interface Place {
	id: string;
	name: string;
	website?: string;
	status?: "OPERATIONAL" | "CLOSED_TEMPORARILY" | "CLOSED_PERMANENTLY" | string;
	isGolfCourse: boolean;
	/** Distance from the listed coordinates, km. */
	distanceKm: number;
}

interface RawPlace {
	id: string;
	displayName?: { text?: string };
	websiteUri?: string;
	businessStatus?: string;
	types?: string[];
	location?: { latitude: number; longitude: number };
}

export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
	const rad = Math.PI / 180;
	const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
	return 6371 * 2 * Math.asin(Math.sqrt(a));
}

/** Picks the listed course among Google's results: golf courses first, then the nearest. */
export function pickPlace(places: Place[]): Place | undefined {
	const near = places.filter((p) => p.distanceKm <= 15);
	return [...near].sort((a, b) => Number(b.isGolfCourse) - Number(a.isGolfCourse) || a.distanceKm - b.distanceKm)[0];
}

export async function findPlace(
	query: { name: string; city: string; lat: number; lng: number },
	apiKey: string,
	fetchImpl: typeof fetch = fetch
): Promise<{ place?: Place; candidates: Place[] }> {
	const res = await fetchImpl(ENDPOINT, {
		method: "POST",
		headers: { "content-type": "application/json", "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": FIELDS.join(",") },
		body: JSON.stringify({
			textQuery: `${query.name}, ${query.city}, TX`,
			maxResultCount: 3,
			locationBias: { circle: { center: { latitude: query.lat, longitude: query.lng }, radius: 10_000 } },
		}),
		signal: AbortSignal.timeout(15_000),
	});
	const body = (await res.json()) as { places?: RawPlace[]; error?: { status?: string; message?: string } };
	if (!res.ok) throw new Error(`Places ${res.status}: ${body.error?.status ?? ""} ${body.error?.message ?? ""}`.trim());

	const candidates = (body.places ?? []).map(
		(p): Place => ({
			id: p.id,
			name: p.displayName?.text ?? "",
			website: p.websiteUri,
			status: p.businessStatus,
			isGolfCourse: (p.types ?? []).includes("golf_course"),
			distanceKm: p.location ? distanceKm(query.lat, query.lng, p.location.latitude, p.location.longitude) : Infinity,
		})
	);
	return { place: pickPlace(candidates), candidates };
}
