"use client";
// The interactive map. Uses Leaflet (free, open-source map library) with free
// map tiles from CARTO, built on OpenStreetMap data. No API key needed.
//
// What you can do on the map:
//   - Drag the green pin (or tap anywhere on the map) to move the search center.
//   - Drag the white dot on the edge of the circle to make the search bigger or smaller.
//   - Tap a course dot to see its name and include/skip it.
//
// This file only draws things and reports what the user did (via the on... props).
// The search state itself lives in app/components/searchApp.tsx.

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { distanceMiles, pointEastOf, type LatLng } from "@/app/lib/geo";

const METERS_PER_MILE = 1609.34;
const GREEN = "#26593a"; // matches the site's primary color

// Swap this out if you ever outgrow CARTO's free tier (e.g. for Stadia or MapTiler).
const TILE_URL = "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
const TILE_ATTRIBUTION =
	'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';

export type MapCourse = {
	key: string;
	title: string;
	town: string;
	lat: number;
	lng: number;
	distance: number;
	/** "in" = will be searched, "skipped" = inside circle but turned off, "out" = outside circle */
	status: "in" | "skipped" | "out";
};

// The pins are plain HTML (a "divIcon") so we don't need any image files.
// The outer box is bigger than the visible dot so it's easy to grab with a thumb.
const centerIcon = L.divIcon({
	className: "",
	iconSize: [40, 40],
	iconAnchor: [20, 20],
	html: `<div style="width:40px;height:40px;display:flex;align-items:center;justify-content:center;cursor:grab">
		<div style="width:22px;height:22px;border-radius:9999px;background:${GREEN};border:3px solid white;box-shadow:0 1px 4px rgba(0,0,0,.4)"></div>
	</div>`,
});

const handleIcon = L.divIcon({
	className: "",
	iconSize: [44, 44],
	iconAnchor: [22, 22],
	html: `<div style="width:44px;height:44px;display:flex;align-items:center;justify-content:center;cursor:ew-resize">
		<div style="width:24px;height:24px;border-radius:9999px;background:white;border:3px solid ${GREEN};box-shadow:0 1px 4px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font-size:12px;color:${GREEN};font-weight:700">&harr;</div>
	</div>`,
});

/** Zooms the map to fit the circle whenever `fitKey` changes (e.g. after tapping a city). */
function FitToCircle({ center, radius, fitKey }: { center: LatLng; radius: number; fitKey: number }) {
	const map = useMap();
	useEffect(() => {
		const bounds = L.latLng(center.lat, center.lng).toBounds(radius * METERS_PER_MILE * 2);
		map.fitBounds(bounds, { padding: [16, 16], animate: fitKey > 0 });
		// Only re-fit when asked to, not on every drag.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [fitKey, map]);
	return null;
}

/** Tapping an empty part of the map moves the search center there. */
function TapToMove({ onTap }: { onTap: (point: LatLng) => void }) {
	useMapEvents({ click: (e) => onTap({ lat: e.latlng.lat, lng: e.latlng.lng }) });
	return null;
}

export default function CourseMap({
	center,
	radius,
	courses,
	fitKey,
	onCenterChange,
	onRadiusChange,
	onToggleCourse,
	clampRadius,
}: {
	center: LatLng;
	radius: number;
	courses: MapCourse[];
	fitKey: number;
	onCenterChange: (center: LatLng) => void;
	onRadiusChange: (miles: number) => void;
	onToggleCourse: (key: string) => void;
	clampRadius: (miles: number) => number;
}) {
	// The resize handle sits on the right-hand edge of the circle. While it's being
	// dragged we leave it where the finger is, then snap it back to the edge on release.
	const draggingHandle = useRef(false);
	const [handleRadius, setHandleRadius] = useState(radius);
	useEffect(() => {
		if (!draggingHandle.current) setHandleRadius(radius);
	}, [radius]);

	const handlePosition = useMemo(() => {
		const p = pointEastOf(center, handleRadius);
		return L.latLng(p.lat, p.lng);
	}, [center, handleRadius]);

	const centerPosition = useMemo(() => L.latLng(center.lat, center.lng), [center]);

	return (
		<MapContainer
			center={centerPosition}
			zoom={9}
			className="h-full w-full"
			zoomControl={false}
			attributionControl
		>
			<TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
			<FitToCircle center={center} radius={radius} fitKey={fitKey} />
			<TapToMove onTap={onCenterChange} />

			<Circle
				center={centerPosition}
				radius={radius * METERS_PER_MILE}
				pathOptions={{ color: GREEN, weight: 2, fillColor: GREEN, fillOpacity: 0.08 }}
				interactive={false}
			/>

			{courses.map((course) => (
				<CircleMarker
					key={course.key}
					center={[course.lat, course.lng]}
					radius={course.status === "in" ? 8 : 6}
					bubblingMouseEvents={false}
					pathOptions={
						course.status === "in"
							? { color: "white", weight: 2, fillColor: GREEN, fillOpacity: 1 }
							: course.status === "skipped"
								? { color: GREEN, weight: 2, fillColor: "white", fillOpacity: 1 }
								: { color: "white", weight: 1.5, fillColor: "#9ca3af", fillOpacity: 0.9 }
					}
				>
					<Popup>
						<div className="text-sm">
							<div className="font-semibold">{course.title}</div>
							<div className="text-gray-500">
								{course.town} &middot; {course.distance.toFixed(1)} mi away
							</div>
							{course.status === "out" ? (
								<div className="mt-1 text-gray-500">Outside your search circle</div>
							) : (
								<button
									type="button"
									onClick={() => onToggleCourse(course.key)}
									className="mt-2 w-full rounded border px-2 py-1 font-medium hover:bg-gray-100"
								>
									{course.status === "in" ? "Skip this course" : "Include this course"}
								</button>
							)}
						</div>
					</Popup>
				</CircleMarker>
			))}

			<Marker
				position={centerPosition}
				icon={centerIcon}
				draggable
				eventHandlers={{
					drag: (e) => {
						const p = (e.target as L.Marker).getLatLng();
						onCenterChange({ lat: p.lat, lng: p.lng });
					},
				}}
			/>

			<Marker
				position={handlePosition}
				icon={handleIcon}
				draggable
				eventHandlers={{
					dragstart: () => {
						draggingHandle.current = true;
					},
					drag: (e) => {
						const p = (e.target as L.Marker).getLatLng();
						onRadiusChange(clampRadius(distanceMiles(center, { lat: p.lat, lng: p.lng })));
					},
					dragend: (e) => {
						draggingHandle.current = false;
						const p = (e.target as L.Marker).getLatLng();
						const final = clampRadius(distanceMiles(center, { lat: p.lat, lng: p.lng }));
						onRadiusChange(final);
						setHandleRadius(final);
						// Leaflet keeps the marker where it was dropped; put it back on the circle's edge.
						const snapped = pointEastOf(center, final);
						(e.target as L.Marker).setLatLng([snapped.lat, snapped.lng]);
					},
				}}
			/>
		</MapContainer>
	);
}
