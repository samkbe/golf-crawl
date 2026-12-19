"use client";
// The whole page: map search on the left (or top), results on the right (or instead).
//
// How a search works, start to finish:
//   1. The URL sets the starting point (see app/lib/searchParams.ts).
//   2. The user moves the circle, picks a city, changes the radius or picks a date.
//      Changes are written back into the URL (once a drag settles) so the page can be
//      shared or bookmarked.
//   3. Every course inside the circle is included unless the user unticks it.
//   4. "Find tee times" sends those course keys and the date to /api/tee-times,
//      and results stream in course by course. The place, radius, date and course
//      distances are saved at that moment, so moving the pin afterwards doesn't
//      change (or re-render) the results already on screen.
//
// Phones show one screen at a time: search (map + bottom sheet), then results with
// an "Edit" link back. Each fills the screen exactly, so the browser never scrolls;
// only the results list scrolls. From md up, search sits in a 400px left column
// beside results and the page scrolls normally.

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { SiteHeader } from "@/app/components/siteHeader";
import { SearchMap, type MapCourse } from "@/app/components/search/searchMap";
import { CityChips } from "@/app/components/search/cityChips";
import { SearchControls } from "@/app/components/search/searchControls";
import { CourseList, type CourseInRange } from "@/app/components/search/courseList";
import { DatePicker } from "@/app/components/search/datePicker";
import { BottomSheet } from "@/app/components/search/bottomSheet";
import { ResultsPanel } from "@/app/components/results/resultsPanel";
import type { CourseMeta } from "@/app/components/results/teeTimeTable";
import { ErrorBoundary } from "@/app/components/errorBoundary";
import { useTeeTimeStream } from "@/app/hooks/useTeeTimeStream";
import { useIsDesktop } from "@/app/hooks/useMediaQuery";
import { DEFAULT_STATE, STATES, findRegion, type CourseLocation, type Region } from "@/app/data/locations";
import { distanceMiles, type LatLng } from "@/app/lib/geo";
import { buildSearchQuery, type SearchState } from "@/app/lib/searchParams";
import { resolveDateParam, toIsoDate } from "@/app/lib/dates";
import { DEFAULT_FILTERS, applyFilters, type Filters } from "@/app/lib/teeTimeFilters";
import { cn } from "@/lib/utils";

// Results only re-render when their own props change, not on every drag of the map.
const MemoResultsPanel = memo(ResultsPanel);

/** What the results describe: fixed when "Find tee times" is pressed. */
type SearchedFor = {
	courseMeta: Record<string, CourseMeta>;
	placeLabel: string;
	radiusMiles: number;
	date: Date;
};

/** How long the URL waits for the circle to stop moving before it updates. */
const URL_SYNC_DELAY_MS = 300;

export function SearchApp({ initial, courses }: { initial: SearchState; courses: CourseLocation[] }) {
	const { teeTimes, statuses, counts, pending, error, start } = useTeeTimeStream();
	const isDesktop = useIsDesktop();

	// ---- Search inputs (what the URL encodes) ----
	const [regionSlug, setRegionSlug] = useState<string | null>(initial.regionSlug);
	const [center, setCenter] = useState<LatLng>(initial.center);
	const [radiusMiles, setRadiusMiles] = useState(initial.radiusMiles);
	const [dateParam, setDateParam] = useState<string | null>(initial.date);
	const [excludedKeys, setExcludedKeys] = useState<Set<string>>(new Set(initial.excludedKeys));

	// ---- UI state ----
	const [today, setToday] = useState<Date>(); // the user's clock; unknown until mounted
	const [fitKey, setFitKey] = useState(0);
	const [view, setView] = useState<"search" | "results">("search"); // phones only
	const [searchedFor, setSearchedFor] = useState<SearchedFor | null>(null);
	const [coursesOpen, setCoursesOpen] = useState(false);
	const [panelCollapsed, setPanelCollapsed] = useState(false); // phones only
	const [dateOpen, setDateOpen] = useState(false);
	const [searchAfterDate, setSearchAfterDate] = useState(false);
	const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
	const [hiddenCourseKeys, setHiddenCourseKeys] = useState<Set<string>>(new Set());

	useEffect(() => setToday(new Date()), []);
	const mounted = today !== undefined;
	const date = today ? resolveDateParam(dateParam, today) : undefined;

	// ---- Which courses are inside the circle ----
	const coursesByDistance = useMemo(
		() => courses.map((c) => ({ ...c, miles: distanceMiles(center, c) })).sort((a, b) => a.miles - b.miles),
		[courses, center]
	);
	const inRange: CourseInRange[] = useMemo(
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
	const courseMeta = useMemo(
		() => Object.fromEntries(coursesByDistance.map((c) => [c.key, { city: c.city, miles: c.miles }])) as Record<string, CourseMeta>,
		[coursesByDistance]
	);

	const activeRegion = findRegion(regionSlug);
	const placeLabel = activeRegion?.label ?? "the pin";

	// ---- Keep the URL in sync so any search can be shared or bookmarked ----
	// Waits until a drag settles: writing the URL on every frame is slow, and Safari
	// throws after about 100 writes in 10 seconds.
	useEffect(() => {
		if (!mounted) return;
		const timer = setTimeout(() => {
			const query = buildSearchQuery({ regionSlug, center, radiusMiles, date: dateParam, excludedKeys: [...excludedKeys] });
			window.history.replaceState(null, "", `?${query}`);
		}, URL_SYNC_DELAY_MS);
		return () => clearTimeout(timer);
	}, [mounted, regionSlug, center, radiusMiles, dateParam, excludedKeys]);

	// The latest inputs, saved with each search without re-creating runSearch.
	const resultsPlaceLabel = activeRegion?.label ?? "Map pin";
	const latest = useRef({ courseMeta, resultsPlaceLabel, radiusMiles });
	latest.current = { courseMeta, resultsPlaceLabel, radiusMiles };

	// ---- Searching ----
	const runSearch = useCallback(
		(when: Date | undefined, keys: string[]) => {
			if (!when) {
				// No date yet: ask for one, then carry on with the search.
				setSearchAfterDate(true);
				setCoursesOpen(false);
				setDateOpen(true);
				return;
			}
			if (keys.length === 0) return;
			setCoursesOpen(false);
			const { courseMeta, resultsPlaceLabel, radiusMiles } = latest.current;
			setSearchedFor({ courseMeta, placeLabel: resultsPlaceLabel, radiusMiles, date: when });
			setHiddenCourseKeys(new Set());
			setView("results");
			window.scrollTo({ top: 0 });
			start(toIsoDate(when), keys);
		},
		[start]
	);
	const find = () => runSearch(date, selectedKeys);

	// A URL with a date (e.g. ?near=austin&date=tomorrow) searches right away.
	const autoSearched = useRef(false);
	useEffect(() => {
		if (!mounted || autoSearched.current) return;
		autoSearched.current = true;
		if (initial.date && date && selectedKeys.length > 0) runSearch(date, selectedKeys);
	}, [mounted, initial.date, date, selectedKeys, runSearch]);

	function pickDate(next: Date) {
		setDateParam(toIsoDate(next));
	}

	function confirmDate(next: Date) {
		pickDate(next);
		setDateOpen(false);
		if (searchAfterDate) {
			setSearchAfterDate(false);
			runSearch(next, selectedKeys);
		}
	}

	// ---- Moving the circle ----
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

	function locateMe() {
		const denied = () => toast.error("Couldn't get your location. Pick a city or drag the pin instead.");
		if (!navigator.geolocation) return denied();
		navigator.geolocation.getCurrentPosition(
			(pos) => {
				moveCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
				setFitKey((k) => k + 1);
			},
			denied,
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

	const toggleHiddenCourse = useCallback((key: string) => {
		setHiddenCourseKeys((prev) => {
			const next = new Set(prev);
			if (next.has(key)) next.delete(key);
			else next.add(key);
			return next;
		});
	}, []);
	const showSearch = useCallback(() => setView("search"), []);

	// ---- Results ----
	const unhidden = useMemo(
		() => teeTimes.filter((t) => !t.courseKey || !hiddenCourseKeys.has(t.courseKey)),
		[teeTimes, hiddenCourseKeys]
	);
	const searchedMeta = searchedFor?.courseMeta;
	const milesByCourse = useMemo(
		() => Object.fromEntries(Object.entries(searchedMeta ?? {}).map(([k, m]) => [k, m.miles])),
		[searchedMeta]
	);
	const visibleTeeTimes = useMemo(() => applyFilters(unhidden, filters, milesByCourse), [unhidden, filters, milesByCourse]);

	// Tell the user when a search ends badly.
	const wasPending = useRef(false);
	useEffect(() => {
		const justFinished = wasPending.current && !pending;
		wasPending.current = pending;
		if (!justFinished) return;
		const failed = courses.filter((c) => statuses[c.key] === "failed").map((c) => c.title);
		if (error) toast.error(error);
		else if (failed.length > 0) toast.warning(`Could not load: ${failed.join(", ")}`);
	}, [pending, error, statuses, courses]);

	// ---- Pieces shared by the phone and desktop layouts ----
	const regions = STATES[DEFAULT_STATE].regions;
	const datePickerContent = today ? (
		<DatePicker value={date} today={today} onConfirm={confirmDate} className={isDesktop ? "w-[360px] p-4" : "px-5"} />
	) : null;
	const courseList = (
		<CourseList
			courses={inRange}
			excludedKeys={excludedKeys}
			onToggle={toggleExcluded}
			onSelectAll={() => setExcludedKeys(new Set())}
			onBack={() => setCoursesOpen(false)}
			onFind={find}
			radiusMiles={radiusMiles}
			placeLabel={placeLabel}
		/>
	);
	const controls = (
		<SearchControls
			radiusMiles={radiusMiles}
			onRadiusChange={setRadiusMiles}
			placeLabel={placeLabel}
			date={date}
			onPickDate={pickDate}
			datePicker={{
				open: dateOpen,
				onOpenChange: (open) => {
					setDateOpen(open);
					if (!open) setSearchAfterDate(false);
				},
				inPopover: isDesktop,
				content: datePickerContent,
			}}
			inRangeCount={inRange.length}
			selectedCount={selectedKeys.length}
			onOpenCourses={() => setCoursesOpen(true)}
			emptyCity={activeRegion?.label ?? null}
			onShowAustin={() => pickRegion(findRegion("austin")!)}
			onFind={find}
			today={today}
			collapsed={panelCollapsed}
			onExpand={() => setPanelCollapsed(false)}
		/>
	);

	return (
		<div className="flex h-dvh flex-col overflow-hidden md:mx-auto md:block md:h-auto md:min-h-dvh md:max-w-[1400px] md:overflow-visible md:px-6 md:pb-10">
			<SiteHeader />

			<div className="min-h-0 flex-1 md:flex md:items-start md:gap-6">
				{/* ---------- Search: map + controls ---------- */}
				<section
					aria-label="Search"
					className={cn(
						"flex h-full flex-col md:h-auto md:w-[400px] md:shrink-0 md:gap-4",
						view === "results" && "hidden md:flex"
					)}
				>
					<div className="relative min-h-[140px] flex-1 overflow-hidden bg-[#EEF0EA] md:h-[380px] md:flex-none md:rounded-2xl md:border">
						<SearchMap
							center={center}
							radiusMiles={radiusMiles}
							courses={mapCourses}
							fitKey={fitKey}
							onCenterChange={moveCenter}
							onRadiusChange={setRadiusMiles}
						/>
						<CityChips
							layout="overlay"
							className="md:hidden"
							regions={regions}
							activeSlug={regionSlug}
							onPick={pickRegion}
							onLocate={locateMe}
						/>
					</div>

					{/* Phones: a bottom sheet overlapping the map. Desktop: a card under it. */}
					<div className="relative z-10 -mt-3.5 shrink-0 rounded-t-[20px] bg-white px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-2 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] md:mt-0 md:rounded-2xl md:border md:p-6 md:shadow-none">
						{/* Phones: tap the handle to minimize the panel to its summary and Find button. */}
						<button
							type="button"
							onClick={() => setPanelCollapsed((c) => !c)}
							aria-expanded={!panelCollapsed}
							aria-label={panelCollapsed ? "Show search options" : "Hide search options"}
							className="-mt-2 mb-2 flex h-8 w-full items-center justify-center md:hidden"
						>
							<span className="h-1 w-10 rounded-full bg-neutral-300" />
						</button>
						{isDesktop && coursesOpen ? (
							courseList
						) : (
							<>
								<CityChips
									layout="inline"
									className="mb-6 hidden md:block"
									regions={regions}
									activeSlug={regionSlug}
									onPick={pickRegion}
									onLocate={locateMe}
								/>
								{controls}
							</>
						)}
					</div>
				</section>

				{/* ---------- Results ---------- */}
				<section
					aria-label="Results"
					className={cn(
						"flex h-full min-w-0 flex-col px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-1 md:block md:h-auto md:flex-1 md:p-0",
						view === "search" && "hidden md:block"
					)}
				>
					{searchedFor ? (
						<ErrorBoundary>
							<MemoResultsPanel
								teeTimes={visibleTeeTimes}
								totalFound={teeTimes.length}
								courses={courses}
								statuses={statuses}
								counts={counts}
								pending={pending}
								hiddenKeys={hiddenCourseKeys}
								onToggleCourse={toggleHiddenCourse}
								filters={filters}
								onFiltersChange={setFilters}
								courseMeta={searchedFor.courseMeta}
								date={searchedFor.date}
								placeLabel={searchedFor.placeLabel}
								radiusMiles={searchedFor.radiusMiles}
								isDesktop={isDesktop}
								onEdit={showSearch}
							/>
						</ErrorBoundary>
					) : (
						<div className="flex min-h-[420px] items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-white/60 p-8 text-center">
							<p className="max-w-xs text-[15px] text-muted-foreground">
								Set your area on the map, pick a date, and find tee times.
							</p>
						</div>
					)}
				</section>
			</div>

			{/* Phone sheets (desktop shows these inline or in a popover) */}
			{!isDesktop && (
				<>
					<BottomSheet open={coursesOpen} onOpenChange={setCoursesOpen} title="Courses in range" className="h-[78dvh]">
						{courseList}
					</BottomSheet>
					<BottomSheet
						open={dateOpen}
						onOpenChange={(open) => {
							setDateOpen(open);
							if (!open) setSearchAfterDate(false);
						}}
						title="Pick a date"
					>
						<div className="pt-3">{datePickerContent}</div>
					</BottomSheet>
				</>
			)}
		</div>
	);
}
