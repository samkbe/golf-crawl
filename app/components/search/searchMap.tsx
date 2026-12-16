"use client";
// The interactive map: shows courses as dots and the search area as a circle.
//
// - Drag the white center pin (or tap anywhere on the map) to move the circle.
// - Drag the small handle on the circle's right edge to make it bigger/smaller.
// - Tap a course dot to see its name.
//
// The map itself is MapLibre GL JS drawing free OpenFreeMap tiles (no API key).
// If the tiles fail to load, the pin, handle and circle still work, and so does
// everything outside the map.
// This component doesn't own any search state: it just reports changes up to
// the parent with onCenterChange / onRadiusChange.

import { useEffect, useRef } from "react";
import type { Map as MapLibreMap, Marker, GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { circlePolygon, destination, distanceMiles, type LatLng } from "@/app/lib/geo";
import { MAX_RADIUS_MILES, MIN_RADIUS_MILES } from "@/app/data/locations";

const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

// Same colors as globals.css: --primary, and the spec's excluded / out-of-range dots.
const PRIMARY = "#27593B";
const EXCLUDED = "#A3A3A3";
const OUT_OF_RANGE = "#D4D4D4";

export type MapCourse = {
	key: string;
	title: string;
	lat: number;
	lng: number;
	status: "in" | "excluded" | "out";
};

type Props = {
	center: LatLng;
	radiusMiles: number;
	courses: MapCourse[];
	/** Change this number to make the map zoom to fit the circle (e.g. after picking a city). */
	fitKey: number;
	onCenterChange: (center: LatLng) => void;
	onRadiusChange: (miles: number) => void;
};

export function SearchMap({ center, radiusMiles, courses, fitKey, onCenterChange, onRadiusChange }: Props) {
	const containerRef = useRef<HTMLDivElement>(null);
	const mapRef = useRef<MapLibreMap | null>(null);
	const centerMarkerRef = useRef<Marker | null>(null);
	const handleMarkerRef = useRef<Marker | null>(null);
	const loadedRef = useRef(false);
	const draggingHandleRef = useRef(false);
	const lastDragEndRef = useRef(0);
	const pillRef = useRef<HTMLSpanElement | null>(null);

	// Keep the latest props in refs so map event handlers (created once) always see current values.
	const latest = useRef({ center, radiusMiles, courses, onCenterChange, onRadiusChange });
	latest.current = { center, radiusMiles, courses, onCenterChange, onRadiusChange };

	// 1. Create the map once.
	useEffect(() => {
		let cancelled = false;
		let map: MapLibreMap | undefined;
		let resizeObserver: ResizeObserver | undefined;

		(async () => {
			const maplibregl = (await import("maplibre-gl")).default;
			if (cancelled || !containerRef.current) return;

			const { center: c, radiusMiles: r } = latest.current;
			map = new maplibregl.Map({
				container: containerRef.current,
				style: MAP_STYLE,
				bounds: circleBounds(c, r),
				fitBoundsOptions: { padding: 24 },
				attributionControl: { compact: true },
				dragRotate: false,
				pitchWithRotate: false,
			});
			map.touchZoomRotate.disableRotation();
			map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
			mapRef.current = map;

			// Center pin
			const centerEl = document.createElement("div");
			centerEl.className =
				"h-[30px] w-[30px] rounded-full border-4 border-white shadow-md cursor-grab active:cursor-grabbing";
			centerEl.style.background = PRIMARY;
			centerEl.setAttribute("aria-label", "Search center (drag to move)");
			const centerMarker = new maplibregl.Marker({ element: centerEl, draggable: true })
				.setLngLat([c.lng, c.lat])
				.addTo(map);
			centerMarker.on("drag", () => {
				const p = centerMarker.getLngLat();
				latest.current.onCenterChange({ lat: p.lat, lng: p.lng });
			});
			centerMarker.on("dragend", () => (lastDragEndRef.current = Date.now()));
			centerMarkerRef.current = centerMarker;

			// Radius handle (sits on the circle's right edge)
			// A 28px circle on the edge, with a "35 mi" pill floating above it. The pill is
			// absolutely positioned so the marker's anchor stays the circle's center.
			const handleEl = document.createElement("div");
			handleEl.className =
				"relative flex h-7 w-7 items-center justify-center rounded-full border-2 bg-white shadow-md cursor-ew-resize";
			handleEl.style.borderColor = PRIMARY;
			handleEl.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${PRIMARY}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18 6-6-6-6"/><path d="m9 6-6 6 6 6"/></svg>`;
			handleEl.setAttribute("aria-label", "Search radius (drag to resize)");
			const pill = document.createElement("span");
			pill.className =
				"pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-[13px] font-semibold text-white shadow";
			pill.style.background = PRIMARY;
			pill.textContent = `${r} mi`;
			handleEl.appendChild(pill);
			pillRef.current = pill;
			const edge = destination(c, r, 90);
			const handleMarker = new maplibregl.Marker({ element: handleEl, draggable: true })
				.setLngLat([edge.lng, edge.lat])
				.addTo(map);
			handleMarker.on("dragstart", () => (draggingHandleRef.current = true));
			handleMarker.on("drag", () => {
				const p = handleMarker.getLngLat();
				const miles = distanceMiles(latest.current.center, { lat: p.lat, lng: p.lng });
				latest.current.onRadiusChange(
					Math.round(Math.min(MAX_RADIUS_MILES, Math.max(MIN_RADIUS_MILES, miles)))
				);
			});
			handleMarker.on("dragend", () => {
				draggingHandleRef.current = false;
				lastDragEndRef.current = Date.now();
				// Snap the handle back onto the circle edge
				const { center: cc, radiusMiles: rr } = latest.current;
				const e = destination(cc, rr, 90);
				handleMarker.setLngLat([e.lng, e.lat]);
			});
			handleMarkerRef.current = handleMarker;

			map.on("load", () => {
				if (!map) return;
				const { center: cc, radiusMiles: rr, courses: cs } = latest.current;

				map.addSource("radius", { type: "geojson", data: circleGeoJSON(cc, rr) });
				map.addLayer({
					id: "radius-fill",
					type: "fill",
					source: "radius",
					paint: { "fill-color": PRIMARY, "fill-opacity": 0.12 },
				});
				map.addLayer({
					id: "radius-line",
					type: "line",
					source: "radius",
					paint: { "line-color": PRIMARY, "line-width": 2, "line-dasharray": [2, 1.5] },
				});

				map.addSource("courses", { type: "geojson", data: coursesGeoJSON(cs) });
				map.addLayer({
					id: "course-dots",
					type: "circle",
					source: "courses",
					paint: {
						"circle-radius": ["interpolate", ["linear"], ["zoom"], 6, 4, 11, 8],
						"circle-color": [
							"match",
							["get", "status"],
							"in", PRIMARY,
							"excluded", EXCLUDED,
							OUT_OF_RANGE,
						],
						"circle-stroke-color": "#ffffff",
						"circle-stroke-width": 2,
					},
				});
				map.addLayer({
					id: "course-labels",
					type: "symbol",
					source: "courses",
					minzoom: 9,
					layout: {
						"text-field": ["get", "title"],
						"text-font": ["Noto Sans Regular"],
						"text-size": 12,
						"text-offset": [0, 1.1],
						"text-anchor": "top",
						"text-optional": true,
					},
					paint: {
						"text-color": "#171717",
						"text-halo-color": "#ffffff",
						"text-halo-width": 1.5,
					},
				});

				loadedRef.current = true;
			});
			// Compact attribution opens itself once the tiles' credits arrive; fold it
			// back to the "i" button (MapLibre does the same on the first drag).
			map.once("idle", () => {
				const attrib = map?.getContainer().querySelector(".maplibregl-ctrl-attrib");
				attrib?.classList.remove("maplibregl-compact-show");
				attrib?.removeAttribute("open");
			});

			// Tap a course dot = show its name. Tap anywhere else = move the circle there.
			map.on("click", (e) => {
				if (!map || Date.now() - lastDragEndRef.current < 300) return;
				const hits = loadedRef.current
					? map.queryRenderedFeatures(e.point, { layers: ["course-dots"] })
					: [];
				if (hits.length > 0) {
					const title = String(hits[0].properties?.title ?? "");
					const geom = hits[0].geometry as GeoJSON.Point;
					new maplibregl.Popup({ closeButton: false, offset: 10 })
						.setLngLat(geom.coordinates as [number, number])
						.setText(title)
						.addTo(map);
					return;
				}
				latest.current.onCenterChange({ lat: e.lngLat.lat, lng: e.lngLat.lng });
			});
			map.on("mouseenter", "course-dots", () => map && (map.getCanvas().style.cursor = "pointer"));
			map.on("mouseleave", "course-dots", () => map && (map.getCanvas().style.cursor = ""));
			// Tile or style errors: keep going. The markers and controls still work.
			map.on("error", () => {});

			// The map is hidden on phones while results show; redraw when it's visible again.
			resizeObserver = new ResizeObserver(() => map?.resize());
			resizeObserver.observe(containerRef.current);
		})();

		return () => {
			cancelled = true;
			resizeObserver?.disconnect();
			loadedRef.current = false;
			map?.remove();
			mapRef.current = null;
		};
	}, []);

	// 2. Redraw the circle and pins when center or radius change.
	useEffect(() => {
		const map = mapRef.current;
		if (pillRef.current) pillRef.current.textContent = `${radiusMiles} mi`;
		centerMarkerRef.current?.setLngLat([center.lng, center.lat]);
		if (!draggingHandleRef.current) {
			const e = destination(center, radiusMiles, 90);
			handleMarkerRef.current?.setLngLat([e.lng, e.lat]);
		}
		if (map && loadedRef.current) {
			(map.getSource("radius") as GeoJSONSource | undefined)?.setData(
				circleGeoJSON(center, radiusMiles)
			);
		}
	}, [center, radiusMiles]);

	// 3. Recolor course dots when which courses are "in" changes.
	useEffect(() => {
		const map = mapRef.current;
		if (map && loadedRef.current) {
			(map.getSource("courses") as GeoJSONSource | undefined)?.setData(coursesGeoJSON(courses));
		}
	}, [courses]);

	// 4. Zoom to fit the circle when asked (city button, "near me", first load).
	useEffect(() => {
		const map = mapRef.current;
		if (!map || fitKey === 0) return;
		const { center: c, radiusMiles: r } = latest.current;
		map.fitBounds(circleBounds(c, r), { padding: 24, duration: 800 });
	}, [fitKey]);

	return <div ref={containerRef} className="h-full w-full" />;
}

function circleBounds(c: LatLng, miles: number): [[number, number], [number, number]] {
	const n = destination(c, miles, 0);
	const s = destination(c, miles, 180);
	const e = destination(c, miles, 90);
	const w = destination(c, miles, 270);
	return [
		[w.lng, s.lat],
		[e.lng, n.lat],
	];
}

function circleGeoJSON(c: LatLng, miles: number): GeoJSON.Feature<GeoJSON.Polygon> {
	return {
		type: "Feature",
		properties: {},
		geometry: { type: "Polygon", coordinates: [circlePolygon(c, miles)] },
	};
}

function coursesGeoJSON(courses: MapCourse[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
	return {
		type: "FeatureCollection",
		features: courses.map((c) => ({
			type: "Feature",
			properties: { key: c.key, title: c.title, status: c.status },
			geometry: { type: "Point", coordinates: [c.lng, c.lat] },
		})),
	};
}
