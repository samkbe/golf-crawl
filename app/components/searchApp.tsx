"use client";
// The main search screen: map + search controls + results.
//
// How it fits together:
//   1. app/page.tsx reads the URL and passes the starting search in as `initial`.
//   2. This component keeps the search (center, radius, date, skipped courses) in state.
//   3. Courses inside the circle (minus skipped ones) are the ones that get searched.
//   4. Whenever the search changes, the URL is updated to match, so it can be shared.
//   5. "Find Tee Times" calls the same /api/tee-times endpoint as before.

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDays, format, isSameDay, startOfDay } from "date-fns";
import { CalendarIcon, ChevronDownIcon, LocateFixedIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

import { CourseProgress } from "@/app/components/courseProgress";
import { ErrorBoundary } from "@/app/components/errorBoundary";
import { TeeTimeTable } from "@/app/components/teeTimeTable";
import type { MapCourse } from "@/app/components/courseMap";
import { COURSE_LOCATIONS } from "@/app/data/courseLocations";
import { ALL_CITIES, MAX_RADIUS, MIN_RADIUS, findCity } from "@/app/data/regions";
import { useTeeTimeStream } from "@/app/hooks/useTeeTimeStream";
import { distanceMiles, type LatLng } from "@/app/lib/geo";
import { clampRadius, resolveDate, toQueryString, type SearchState } from "@/app/lib/searchUrl";
import logo from "@/app/logo.png";

// Leaflet only works in the browser, so the map is loaded client-side only.
const CourseMap = dynamic(() => import("@/app/components/courseMap"), {
	ssr: false,
	loading: () => <div className="h-full w-full animate-pulse bg-gray-200" />,
});

const URL_UPDATE_DELAY_MS = 400;

const chip =
	"shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap";
const chipOn = "border-primary bg-primary text-primary-foreground";
const chipOff = "border-gray-300 bg-white/70 hover:bg-gray-100";

/** How many courses are within a city's default radius (shown on the city buttons). */
const COURSES_PER_CITY: Record<string, number> = Object.fromEntries(
	ALL_CITIES.map((city) => [
		city.slug,
		COURSE_LOCATIONS.filter((c) => distanceMiles(city, c) <= city.defaultRadius).length,
	])
);

export function SearchApp({ initial }: { initial: SearchState }) {
	const { teeTimes, statuses, counts, pending, error, start } = useTeeTimeStream();

	// ---- The search, as chosen by the user ----
	const [citySlug, setCitySlug] = useState(initial.citySlug);
	const [center, setCenter] = useState<LatLng>(initial.center);
	const [radius, setRadius] = useState(initial.radius);
	const [date, setDate] = useState<Date | null>(null);
	// Today is picked by default, but only goes in the URL once someone actually chooses a date
	// (otherwise every refresh would kick off a search).
	const [dateChosen, setDateChosen] = useState(false);
	function chooseDate(d: Date) {
		setDate(d);
		setDateChosen(true);
	}
	const [skipped, setSkipped] = useState<Set<string>>(new Set(initial.skip));
	// Bumping this number tells the map to zoom to fit the circle.
	const [fitKey, setFitKey] = useState(0);

	// ---- Results UI ----
	const [hasSubmitted, setHasSubmitted] = useState(false);
	const [hiddenCourseKeys, setHiddenCourseKeys] = useState<Set<string>>(new Set());
	const [showCourseList, setShowCourseList] = useState(false);
	const [calendarOpen, setCalendarOpen] = useState(false);
	const resultsRef = useRef<HTMLDivElement>(null);

	// Every course, with its distance from the center and whether it'll be searched.
	const mapCourses: MapCourse[] = useMemo(
		() =>
			COURSE_LOCATIONS.map((c) => {
				const distance = distanceMiles(center, c);
				const status: MapCourse["status"] =
					distance > radius ? "out" : skipped.has(c.key) ? "skipped" : "in";
				return { ...c, distance, status };
			}).sort((a, b) => a.distance - b.distance),
		[center, radius, skipped]
	);
	const inCircle = useMemo(() => mapCourses.filter((c) => c.status !== "out"), [mapCourses]);
	const selectedKeys = inCircle.filter((c) => c.status === "in").map((c) => c.key);
	// Only remember skips that matter for this circle.
	const skipForUrl = inCircle.filter((c) => c.status === "skipped").map((c) => c.key).join(",");

	// ---- Keep the URL in sync with the search (debounced so dragging doesn't spam it) ----
	useEffect(() => {
		const timer = setTimeout(() => {
			const query = toQueryString({
				citySlug,
				center,
				radius,
				date: dateChosen ? date : null,
				skip: skipForUrl ? skipForUrl.split(",") : [],
			});
			const url = `${window.location.pathname}?${query}`;
			if (url !== `${window.location.pathname}${window.location.search}`) {
				window.history.replaceState(null, "", url);
			}
		}, URL_UPDATE_DELAY_MS);
		return () => clearTimeout(timer);
	}, [citySlug, center, radius, date, dateChosen, skipForUrl]);

	// ---- Actions ----
	const runSearch = useCallback(
		(searchDate: Date | null, keys: string[]) => {
			if (!searchDate) {
				toast.error("Pick a date first");
				return;
			}
			if (keys.length === 0) {
				toast.error("No courses in your search area. Try a bigger circle.");
				return;
			}
			setHasSubmitted(true);
			setHiddenCourseKeys(new Set());
			start(format(searchDate, "yyyy-MM-dd"), keys);
			// On phones the results are below the fold, so scroll down to them.
			setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
		},
		[start]
	);

	// If the link had a date in it (e.g. ?city=austin&date=today), search right away.
	const didAutoSearch = useRef(false);
	useEffect(() => {
		if (didAutoSearch.current) return;
		didAutoSearch.current = true;
		const fromUrl = resolveDate(initial.date);
		if (initial.date && !fromUrl) toast.warning("That date has passed. Pick a new one.");
		if (fromUrl) {
			chooseDate(fromUrl);
			runSearch(fromUrl, selectedKeys);
		} else {
			setDate(startOfDay(new Date()));
		}
		// Runs once on page load only.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	function selectCity(slug: string) {
		const city = findCity(slug);
		if (!city) return;
		setCitySlug(city.slug);
		setCenter({ lat: city.lat, lng: city.lng });
		setRadius(city.defaultRadius);
		setFitKey((k) => k + 1);
	}

	function moveCenter(point: LatLng) {
		setCitySlug(null);
		setCenter(point);
	}

	function goToMyLocation() {
		if (!navigator.geolocation) {
			toast.error("Your browser can't share your location");
			return;
		}
		navigator.geolocation.getCurrentPosition(
			(pos) => {
				moveCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
				setFitKey((k) => k + 1);
			},
			() => toast.error("Couldn't get your location")
		);
	}

	function toggleCourse(key: string) {
		setSkipped((prev) => {
			const next = new Set(prev);
			if (next.has(key)) next.delete(key);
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

	// ---- Toasts when a search finishes (same behavior as the old page) ----
	const wasPending = useRef(false);
	useEffect(() => {
		const justFinished = wasPending.current && !pending;
		wasPending.current = pending;
		if (!justFinished) return;

		const failedTitles = COURSE_LOCATIONS.filter((c) => statuses[c.key] === "failed").map((c) => c.title);
		if (error) toast.error(error);
		else if (teeTimes.length === 0 && failedTitles.length > 0)
			toast.error(`Failed to fetch tee times for: ${failedTitles.join(", ")}`);
		else if (teeTimes.length === 0) toast.error("No tee times found for the selected courses");
		else if (failedTitles.length > 0) toast.warning(`Could not load: ${failedTitles.join(", ")}`);
	}, [pending, error, statuses, teeTimes.length]);

	const visibleTeeTimes = useMemo(
		() => teeTimes.filter((t) => !t.courseKey || !hiddenCourseKeys.has(t.courseKey)),
		[teeTimes, hiddenCourseKeys]
	);

	const today = startOfDay(new Date());
	const tomorrow = addDays(today, 1);
	const isToday = date ? isSameDay(date, today) : false;
	const isTomorrow = date ? isSameDay(date, tomorrow) : false;

	return (
		<div className="min-h-screen flex flex-col p-2 md:p-4 max-w-7xl mx-auto">
			<header className="flex justify-center md:justify-start mt-2 mb-3">
				<Image src={logo} alt="ATX Tee Times" className="h-10 md:h-16 w-auto object-contain" priority />
			</header>

			<div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_360px] md:items-start">
				{/* ---- Map ---- */}
				<div className="relative z-0 min-w-0 h-[45vh] min-h-[280px] md:h-[600px] overflow-hidden rounded-lg border bg-white">
					<CourseMap
						center={center}
						radius={radius}
						courses={mapCourses}
						fitKey={fitKey}
						onCenterChange={moveCenter}
						onRadiusChange={setRadius}
						onToggleCourse={toggleCourse}
						clampRadius={clampRadius}
					/>
				</div>

				{/* ---- Search controls ---- */}
				<section className="min-w-0 rounded-lg bg-white/70 backdrop-blur-md p-3 md:p-4 space-y-4">
					{/* Where */}
					<div>
						<h2 className="text-sm font-semibold text-gray-600 mb-2">Where</h2>
						<div className="-mx-3 px-3 md:mx-0 md:px-0 flex gap-2 overflow-x-auto md:flex-wrap pb-1">
							<button type="button" onClick={goToMyLocation} className={cn(chip, chipOff, "flex items-center gap-1")}>
								<LocateFixedIcon className="size-4" /> Near me
							</button>
							{ALL_CITIES.map((city) => (
								<button
									key={city.slug}
									type="button"
									aria-pressed={citySlug === city.slug}
									onClick={() => selectCity(city.slug)}
									className={cn(chip, citySlug === city.slug ? chipOn : chipOff)}
								>
									{city.name}
									{COURSES_PER_CITY[city.slug] === 0 && (
										<span className="ml-1 text-xs font-normal opacity-70">soon</span>
									)}
								</button>
							))}
						</div>
					</div>

					{/* How far */}
					<div>
						<div className="flex items-baseline justify-between mb-2">
							<h2 className="text-sm font-semibold text-gray-600">How far</h2>
							<span className="text-sm font-semibold">Within {radius} miles</span>
						</div>
						<Slider
							value={[radius]}
							min={MIN_RADIUS}
							max={MAX_RADIUS}
							step={1}
							onValueChange={([value]) => setRadius(value)}
							onValueCommit={() => setFitKey((k) => k + 1)}
							className="py-2"
							aria-label="Search radius in miles"
						/>
						<p className="mt-1 text-xs text-gray-500">
							Drag the pin or tap the map to move. Drag the &harr; dot to resize.
						</p>
					</div>

					{/* When */}
					<div>
						<h2 className="text-sm font-semibold text-gray-600 mb-2">When</h2>
						<div className="flex gap-2">
							<button type="button" onClick={() => chooseDate(today)} className={cn(chip, isToday ? chipOn : chipOff)}>
								Today
							</button>
							<button
								type="button"
								onClick={() => chooseDate(tomorrow)}
								className={cn(chip, isTomorrow ? chipOn : chipOff)}
							>
								Tomorrow
							</button>
							<Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
								<PopoverTrigger asChild>
									<button
										type="button"
										className={cn(chip, date && !isToday && !isTomorrow ? chipOn : chipOff, "flex items-center gap-1")}
									>
										<CalendarIcon className="size-4" />
										{date && !isToday && !isTomorrow ? format(date, "EEE, MMM d") : "Pick date"}
									</button>
								</PopoverTrigger>
								<PopoverContent className="w-auto p-0" align="end">
									<Calendar
										mode="single"
										selected={date ?? undefined}
										onSelect={(d) => {
											if (d) chooseDate(d);
											setCalendarOpen(false);
										}}
										defaultMonth={date ?? undefined}
										disabled={{ before: today }}
									/>
								</PopoverContent>
							</Popover>
						</div>
					</div>

					{/* Which courses */}
					<div>
						{inCircle.length === 0 ? (
							<p className="rounded-md bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
								No courses in this area yet. We only cover the Austin area for now, with more of Texas coming soon.
							</p>
						) : (
							<>
								<button
									type="button"
									onClick={() => setShowCourseList((v) => !v)}
									className="flex w-full items-center justify-between text-sm"
									aria-expanded={showCourseList}
								>
									<span>
										<span className="font-semibold">{selectedKeys.length}</span> of {inCircle.length} courses in
										your area
									</span>
									<span className="flex items-center gap-1 text-gray-600">
										{showCourseList ? "Hide" : "Edit"}
										<ChevronDownIcon className={cn("size-4 transition-transform", showCourseList && "rotate-180")} />
									</span>
								</button>
								{showCourseList && (
									<ul className="mt-2 flex flex-wrap gap-2">
										{inCircle.map((c) => (
											<li key={c.key}>
												<button
													type="button"
													aria-pressed={c.status === "in"}
													onClick={() => toggleCourse(c.key)}
													className={cn(chip, c.status === "in" ? chipOn : chipOff, c.status !== "in" && "line-through text-gray-500")}
												>
													{c.title}
													<span className="ml-1 text-xs font-normal opacity-70">{Math.round(c.distance)} mi</span>
												</button>
											</li>
										))}
									</ul>
								)}
							</>
						)}
					</div>

					<Button
						className="w-full text-md h-11"
						disabled={pending || selectedKeys.length === 0 || !date}
						onClick={() => runSearch(date, selectedKeys)}
					>
						{pending
							? "Fetching Tee Times..."
							: selectedKeys.length > 0
								? `Find Tee Times (${selectedKeys.length} course${selectedKeys.length === 1 ? "" : "s"})`
								: "Find Tee Times"}
					</Button>
				</section>
			</div>

			{/* ---- Results ---- */}
			<div ref={resultsRef} className="mt-4 scroll-mt-2">
				{hasSubmitted && (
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
				)}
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
