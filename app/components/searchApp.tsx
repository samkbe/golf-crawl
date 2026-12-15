"use client";
// The whole search page: map, city buttons, radius, date, course list, and results.
//
// How a search works, start to finish:
//   1. The URL sets the starting point (see app/lib/searchParams.ts).
//   2. The user moves the circle / picks a city / changes the radius / picks a date.
//      Every change is written back into the URL so the page can be shared or bookmarked.
//   3. Every course inside the circle is included (the user can untick some).
//   4. "Find Tee Times" sends those course keys + the date to /api/tee-times,
//      exactly like the old page did, and results stream into the table.

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format, addDays, parse } from "date-fns";
import { toast } from "sonner";
import { CalendarIcon, LocateFixedIcon, MapPinIcon } from "lucide-react";

import { SearchMap, type MapCourse } from "@/app/components/searchMap";
import { TeeTimeTable } from "@/app/components/teeTimeTable";
import { CourseProgress } from "@/app/components/courseProgress";
import { ErrorBoundary } from "@/app/components/errorBoundary";
import { useTeeTimeStream } from "@/app/hooks/useTeeTimeStream";
import {
	COURSE_LOCATIONS,
	DEFAULT_STATE,
	MAX_RADIUS_MILES,
	MIN_RADIUS_MILES,
	STATES,
	findRegion,
	type Region,
} from "@/app/data/locations";
import { distanceMiles, type LatLng } from "@/app/lib/geo";
import { buildSearchQuery, type SearchState } from "@/app/lib/searchParams";
import logo from "@/app/logo.png";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

const panel = "rounded-lg bg-white/50 backdrop-blur-md";

export function SearchApp({ initial }: { initial: SearchState }) {
	const { teeTimes, statuses, counts, pending, error, start } = useTeeTimeStream();

	// ---- Search inputs (these are what the URL encodes) ----
	const [regionSlug, setRegionSlug] = useState<string | null>(initial.regionSlug);
	const [center, setCenter] = useState<LatLng>(initial.center);
	const [radiusMiles, setRadiusMiles] = useState(initial.radiusMiles);
	const [dateParam, setDateParam] = useState<string | null>(initial.date);
	const [excludedKeys, setExcludedKeys] = useState<Set<string>>(new Set(initial.excludedKeys));

	// ---- UI-only state ----
	const [fitKey, setFitKey] = useState(0);
	const [mounted, setMounted] = useState(false);
	const [datePickerOpen, setDatePickerOpen] = useState(false);
	const [hasSubmitted, setHasSubmitted] = useState(false);
	const [hiddenCourseKeys, setHiddenCourseKeys] = useState<Set<string>>(new Set());

	useEffect(() => setMounted(true), []);

	// "today"/"tomorrow" depend on the user's clock, so only work them out in the browser.
	const date = mounted ? resolveDate(dateParam) : undefined;

	// ---- Which courses are inside the circle ----
	const coursesByDistance = useMemo(
		() =>
			COURSE_LOCATIONS.map((c) => ({ ...c, miles: distanceMiles(center, c) })).sort(
				(a, b) => a.miles - b.miles
			),
		[center]
	);
	const inRange = useMemo(
		() => coursesByDistance.filter((c) => c.miles <= radiusMiles),
		[coursesByDistance, radiusMiles]
	);
	const selectedKeys = useMemo(
		() => inRange.filter((c) => !excludedKeys.has(c.key)).map((c) => c.key),
		[inRange, excludedKeys]
	);
	const mapCourses: MapCourse[] = useMemo(
		() =>
			coursesByDistance.map((c) => ({
				key: c.key,
				title: c.title,
				lat: c.lat,
				lng: c.lng,
				status: c.miles > radiusMiles ? "out" : excludedKeys.has(c.key) ? "excluded" : "in",
			})),
		[coursesByDistance, radiusMiles, excludedKeys]
	);

	// ---- Keep the URL in sync so any search can be shared/bookmarked ----
	useEffect(() => {
		if (!mounted) return;
		const query = buildSearchQuery({
			regionSlug,
			center,
			radiusMiles,
			date: dateParam,
			excludedKeys: [...excludedKeys],
		});
		window.history.replaceState(null, "", `?${query}`);
	}, [mounted, regionSlug, center, radiusMiles, dateParam, excludedKeys]);

	// ---- Actions ----
	const runSearch = useCallback(
		(when: Date | undefined, keys: string[]) => {
			if (!when) {
				toast.error("Pick a date first");
				setDatePickerOpen(true);
				return;
			}
			if (keys.length === 0) {
				toast.error("No courses inside the circle. Try a bigger radius.");
				return;
			}
			setHasSubmitted(true);
			setHiddenCourseKeys(new Set());
			start(format(when, "yyyy-MM-dd"), keys);
		},
		[start]
	);

	// If the URL came with a date (e.g. ?near=austin&date=tomorrow), search right away.
	const autoSearched = useRef(false);
	useEffect(() => {
		if (!mounted || autoSearched.current) return;
		autoSearched.current = true;
		if (initial.date && date && selectedKeys.length > 0) runSearch(date, selectedKeys);
	}, [mounted, initial.date, date, selectedKeys, runSearch]);

	function pickRegion(region: Region) {
		setRegionSlug(region.slug);
		setCenter({ lat: region.lat, lng: region.lng });
		setRadiusMiles(region.radiusMiles);
		setFitKey((k) => k + 1);
	}

	function moveCenter(next: LatLng) {
		setRegionSlug(null); // no longer exactly on a preset city
		setCenter(next);
	}

	function changeRadius(miles: number) {
		setRadiusMiles(miles);
	}

	function locateMe() {
		if (!navigator.geolocation) {
			toast.error("Your browser can't share its location");
			return;
		}
		navigator.geolocation.getCurrentPosition(
			(pos) => {
				moveCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
				setFitKey((k) => k + 1);
			},
			() => toast.error("Couldn't get your location"),
			{ enableHighAccuracy: false, timeout: 10000 }
		);
	}

	function toggleExcluded(key: string, include: boolean) {
		setExcludedKeys((prev) => {
			const next = new Set(prev);
			if (include) next.delete(key);
			else next.add(key);
			return next;
		});
	}

	function toggleCourseVisibility(key: string) {
		setHiddenCourseKeys((prev) => {
			const next = new Set(prev);
			if (next.has(key)) next.delete(key);
			else next.add(key);
			return next;
		});
	}

	// ---- Results ----
	const visibleTeeTimes = useMemo(
		() => teeTimes.filter((t) => !t.courseKey || !hiddenCourseKeys.has(t.courseKey)),
		[teeTimes, hiddenCourseKeys]
	);

	// Same "search finished" messages as the old page
	const wasPending = useRef(false);
	useEffect(() => {
		const justFinished = wasPending.current && !pending;
		wasPending.current = pending;
		if (!justFinished) return;

		const failedTitles = COURSE_LOCATIONS.filter((c) => statuses[c.key] === "failed").map(
			(c) => c.title
		);
		if (error) toast.error(error);
		else if (teeTimes.length === 0 && failedTitles.length > 0)
			toast.error(`Failed to fetch tee times for: ${failedTitles.join(", ")}`);
		else if (teeTimes.length === 0) toast.error("No tee times found for the selected courses");
		else if (failedTitles.length > 0) toast.warning(`Could not load: ${failedTitles.join(", ")}`);
	}, [pending, error, statuses, teeTimes.length]);

	const regions = STATES[DEFAULT_STATE].regions;
	const activeRegion = findRegion(regionSlug);

	return (
		<div className="min-h-screen flex flex-col p-2 md:p-4 max-w-7xl mx-auto">
			<header className="flex justify-center md:justify-start mt-2 mb-3 md:mt-4 md:mb-4">
				<Image
					src={logo}
					alt="ATX Tee Times"
					className="h-10 md:h-16 w-auto object-contain"
					priority
				/>
			</header>

			<div className="flex flex-col md:flex-row gap-3 md:gap-4 md:items-start">
				{/* ---------- Left column (top on phones): map + search controls ---------- */}
				<section className="w-full md:w-[400px] md:shrink-0 space-y-3">
					<div className="relative h-[45vh] min-h-[280px] max-h-[460px] overflow-hidden rounded-lg border shadow-sm bg-muted">
						<SearchMap
							center={center}
							radiusMiles={radiusMiles}
							courses={mapCourses}
							fitKey={fitKey}
							onCenterChange={moveCenter}
							onRadiusChange={changeRadius}
						/>

						{/* City buttons float over the top of the map */}
						<div className="absolute inset-x-0 top-0 z-10 flex gap-2 overflow-x-auto p-2 [scrollbar-width:none]">
							<button
								type="button"
								onClick={locateMe}
								aria-label="Search near me"
								className="flex shrink-0 items-center justify-center rounded-xl border bg-white/90 px-2.5 py-1 shadow-sm backdrop-blur hover:bg-white"
							>
								<LocateFixedIcon className="size-4" />
							</button>
							{regions.map((region) => {
								const active = region.slug === regionSlug;
								return (
									<button
										key={region.slug}
										type="button"
										onClick={() => pickRegion(region)}
										aria-pressed={active}
										className={cn(
											"shrink-0 rounded-xl border px-3 py-1 text-sm font-medium shadow-sm backdrop-blur transition-colors",
											active
												? "border-primary bg-primary text-primary-foreground"
												: "bg-white/90 hover:bg-white"
										)}
									>
										{region.label}
									</button>
								);
							})}
						</div>
					</div>

					<form
						className={cn(panel, "p-4 space-y-5")}
						onSubmit={(e) => {
							e.preventDefault();
							runSearch(date, selectedKeys);
						}}
					>
						{/* Radius */}
						<div>
							<Label className="mb-3 block text-sm">
								Within <span className="font-bold">{radiusMiles} miles</span>
								{activeRegion ? ` of ${activeRegion.label}` : " of the pin"}
							</Label>
							<Slider
								min={MIN_RADIUS_MILES}
								max={MAX_RADIUS_MILES}
								step={1}
								value={[radiusMiles]}
								onValueChange={(v) => changeRadius(v[0])}
								aria-label="Search radius in miles"
							/>
						</div>

						{/* Date */}
						<Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
							<PopoverTrigger asChild>
								<Button
									type="button"
									variant="outline"
									className={cn(
										"w-full justify-start bg-white/70 text-left font-normal",
										!date && "text-muted-foreground"
									)}
								>
									<CalendarIcon className="mr-2 size-4" />
									{date ? format(date, "EEEE, MMMM d") : "Pick a date"}
								</Button>
							</PopoverTrigger>
							<PopoverContent className="w-auto p-0" align="start">
								<Calendar
									mode="single"
									selected={date}
									defaultMonth={date}
									disabled={{ before: new Date() }}
									onSelect={(d) => {
										setDateParam(d ? format(d, "yyyy-MM-dd") : null);
										setDatePickerOpen(false);
									}}
								/>
							</PopoverContent>
						</Popover>

						{/* Courses inside the circle */}
						{inRange.length === 0 ? (
							<NoCoursesHere onPickAustin={() => pickRegion(findRegion("austin")!)} />
						) : (
							<Accordion type="single" collapsible>
								<AccordionItem value="courses" className="border-b-0">
									<AccordionTrigger className="py-0 text-sm font-semibold hover:no-underline">
										<span className="flex items-center gap-2">
											<span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
												{selectedKeys.length}
											</span>
											{selectedKeys.length === 1 ? "course" : "courses"} in range
										</span>
									</AccordionTrigger>
									<AccordionContent>
										<ul className="mt-3 space-y-3">
											{inRange.map((c) => (
												<li key={c.key} className="flex items-center gap-3">
													<Checkbox
														id={`course-${c.key}`}
														checked={!excludedKeys.has(c.key)}
														onCheckedChange={(checked) =>
															toggleExcluded(c.key, checked === true)
														}
														className="h-5 w-5"
													/>
													<Label
														htmlFor={`course-${c.key}`}
														className="flex flex-1 cursor-pointer items-baseline justify-between gap-2 text-sm"
													>
														<span>{c.title}</span>
														<span className="text-xs font-normal text-muted-foreground">
															{c.city} &middot; {Math.round(c.miles)} mi
														</span>
													</Label>
												</li>
											))}
										</ul>
									</AccordionContent>
								</AccordionItem>
							</Accordion>
						)}

						<Button
							className="w-full text-md"
							type="submit"
							disabled={pending || selectedKeys.length === 0}
						>
							{pending ? "Fetching Tee Times..." : "Find Tee Times"}
						</Button>
					</form>
				</section>

				{/* ---------- Right column (below on phones): results ---------- */}
				<section className="w-full min-w-0 flex-1">
					{hasSubmitted ? (
						<ErrorBoundary>
							<CourseProgress
								courses={COURSE_LOCATIONS}
								statuses={statuses}
								counts={counts}
								pending={pending}
								hiddenKeys={hiddenCourseKeys}
								onToggle={toggleCourseVisibility}
							/>
							<TeeTimeTable data={visibleTeeTimes} pending={pending && teeTimes.length === 0} />
						</ErrorBoundary>
					) : (
						<div className={cn(panel, "hidden md:flex items-center justify-center min-h-[400px]")}>
							<p className="text-muted-foreground">
								Set your area on the map, pick a date, and find tee times
							</p>
						</div>
					)}
				</section>
			</div>

			<footer className="mt-auto pt-8 mb-4 text-center text-sm text-muted-foreground space-y-1">
				<p>
					Built by Sam B &middot;{" "}
					<a href="mailto:atxteetimessupport@gmail.com" className="underline hover:text-foreground">
						atxteetimessupport@gmail.com
					</a>
				</p>
				<p>
					<a
						href="https://buymeacoffee.com/samkbe"
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex items-center gap-1 underline hover:text-foreground"
					>
						☕ Buy Me a Coffee
					</a>
				</p>
			</footer>
		</div>
	);
}

// Shown when the circle has no courses in it (e.g. Dallas, until we add courses there).
function NoCoursesHere({ onPickAustin }: { onPickAustin: () => void }) {
	return (
		<div className="rounded-md border border-dashed bg-white/60 p-3 text-sm">
			<p className="font-semibold">No courses here yet</p>
			<p className="mt-1 text-muted-foreground">
				We&apos;re only checking courses around Austin right now. More Texas cities are coming
				soon.
			</p>
			<button
				type="button"
				onClick={onPickAustin}
				className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary underline"
			>
				<MapPinIcon className="size-3.5" /> Show Austin courses
			</button>
		</div>
	);
}

/** "today" / "tomorrow" / "2026-12-20" -> a Date (or undefined if missing or in the past). */
function resolveDate(param: string | null): Date | undefined {
	if (!param) return undefined;
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	let d: Date;
	if (param === "today") d = today;
	else if (param === "tomorrow") d = addDays(today, 1);
	else d = parse(param, "yyyy-MM-dd", new Date());
	if (isNaN(d.getTime()) || d < today) return undefined;
	return d;
}
