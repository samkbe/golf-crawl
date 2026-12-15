// Small map-math helpers. All distances are in miles.

const EARTH_RADIUS_MILES = 3958.8;
const toRadians = (deg: number) => (deg * Math.PI) / 180;

export type LatLng = { lat: number; lng: number };

/** Straight-line ("as the crow flies") distance between two points, in miles. */
export function distanceMiles(a: LatLng, b: LatLng): number {
	const dLat = toRadians(b.lat - a.lat);
	const dLng = toRadians(b.lng - a.lng);
	const h =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
	return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(h));
}

/** The point `miles` due east of `center`. Used to place the radius drag handle. */
export function pointEastOf(center: LatLng, miles: number): LatLng {
	const lngDelta = (miles / (EARTH_RADIUS_MILES * Math.cos(toRadians(center.lat)))) * (180 / Math.PI);
	return { lat: center.lat, lng: center.lng + lngDelta };
}
