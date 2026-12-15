// Small map math helpers. No libraries needed.

const EARTH_RADIUS_MILES = 3958.8;

export type LatLng = { lat: number; lng: number };

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

/** Straight-line distance between two points, in miles. */
export function distanceMiles(a: LatLng, b: LatLng): number {
	const dLat = toRad(b.lat - a.lat);
	const dLng = toRad(b.lng - a.lng);
	const h =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
	return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(h));
}

/** The point you reach by going `miles` from `from` in direction `bearingDeg` (0 = north, 90 = east). */
export function destination(from: LatLng, miles: number, bearingDeg: number): LatLng {
	const d = miles / EARTH_RADIUS_MILES;
	const brng = toRad(bearingDeg);
	const lat1 = toRad(from.lat);
	const lng1 = toRad(from.lng);
	const lat2 = Math.asin(
		Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng)
	);
	const lng2 =
		lng1 +
		Math.atan2(
			Math.sin(brng) * Math.sin(d) * Math.cos(lat1),
			Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
		);
	return { lat: toDeg(lat2), lng: toDeg(lng2) };
}

/** A polygon shaped like a circle, for drawing the search radius on the map. */
export function circlePolygon(center: LatLng, miles: number, steps = 64): [number, number][] {
	const coords: [number, number][] = [];
	for (let i = 0; i <= steps; i++) {
		const p = destination(center, miles, (i / steps) * 360);
		coords.push([p.lng, p.lat]);
	}
	return coords;
}
