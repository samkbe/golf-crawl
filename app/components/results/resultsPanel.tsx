"use client";
// The results side: summary bar (phones), progress, filter chips, then cards
// (phones) or the table (md and up). Tee times stream in course by course.
// On phones the panel fills the screen and only the card list scrolls; on desktop the
// table scrolls inside a box sized to the window. Either way the summary, progress and
// filters stay in view. Only one of cards or table is rendered at a time.

import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, MapPinIcon } from "lucide-react";
import type { CourseStatus, TeeTime } from "@/app/types";
import { CourseProgress } from "@/app/components/results/courseProgress";
import { FilterChips } from "@/app/components/results/filterChips";
import { TeeTimeCards, TeeTimeCardsSkeleton } from "@/app/components/results/teeTimeCards";
import { TeeTimeTable, TeeTimeTableSkeleton, type CourseMeta } from "@/app/components/results/teeTimeTable";
import { DEFAULT_FILTERS, type Filters } from "@/app/lib/teeTimeFilters";
import { shortDate } from "@/app/lib/dates";
import { cn } from "@/lib/utils";

export function ResultsPanel({
	teeTimes,
	totalFound,
	courses,
	statuses,
	counts,
	pending,
	hiddenKeys,
	onToggleCourse,
	filters,
	onFiltersChange,
	courseMeta,
	date,
	placeLabel,
	radiusMiles,
	isDesktop,
	onEdit,
}: {
	/** Already filtered and sorted. */
	teeTimes: TeeTime[];
	/** Before filters, for the empty state. */
	totalFound: number;
	courses: { key: string; title: string }[];
	statuses: Record<string, CourseStatus>;
	counts: Record<string, number>;
	pending: boolean;
	hiddenKeys: Set<string>;
	onToggleCourse: (key: string) => void;
	filters: Filters;
	onFiltersChange: (filters: Filters) => void;
	courseMeta: Record<string, CourseMeta>;
	date: Date | undefined;
	placeLabel: string;
	radiusMiles: number;
	isDesktop: boolean;
	onEdit: () => void;
}) {
	const [showDetails, setShowDetails] = useState(false);
	const listRef = useRef<HTMLDivElement>(null);
	// New filters or sort order: start the list from the top again.
	useEffect(() => listRef.current?.scrollTo({ top: 0 }), [filters]);
	const tracked = courses.filter((c) => statuses[c.key]);
	const checked = tracked.filter((c) => statuses[c.key] !== "loading").length;
	const progress = tracked.length ? checked / tracked.length : 0;
	const shown = teeTimes.length;
	const countLabel = `${shown} ${shown === 1 ? "tee time" : "tee times"}`;
	const waitingForFirst = pending && totalFound === 0;

	const detailsToggle = (
		<button
			type="button"
			onClick={() => setShowDetails((v) => !v)}
			aria-expanded={showDetails}
			className="flex h-11 items-center gap-1 text-[13px] font-medium text-primary"
		>
			{showDetails ? "Hide details" : "Details"}
			<ChevronDownIcon className={cn("size-4 transition-transform", showDetails && "rotate-180")} />
		</button>
	);

	return (
		<div className="flex h-full min-h-0 flex-col gap-4 md:h-auto">
			{/* Phones: what was searched, with a way back to change it */}
			<div className="flex min-h-14 items-center gap-3 rounded-2xl border bg-white px-4 py-3 md:hidden">
				<MapPinIcon className="size-5 shrink-0 text-primary" />
				<p className="min-w-0 flex-1 truncate text-[15px]">
					<span className="font-semibold">{placeLabel}</span> · {radiusMiles} mi
					{date && ` · ${shortDate(date)}`}
				</p>
				<button type="button" onClick={onEdit} className="h-11 px-1 text-[15px] font-semibold text-primary">
					Edit
				</button>
			</div>

			{/* Progress: one line and a thin bar */}
			<div className="md:rounded-2xl md:border md:bg-white md:px-6 md:py-5">
				<div className="flex flex-wrap items-center gap-x-6 gap-y-2">
					<div className="flex min-w-0 flex-1 items-baseline justify-between gap-3 md:block">
						<p className="text-[15px] md:text-xl">
							<span className="font-bold">{countLabel}</span>
							<span className="md:hidden">{pending ? " so far" : ""}</span>
							{date && <span className="hidden font-bold md:inline"> · {shortDate(date)}</span>}
						</p>
						<p className="shrink-0 text-[13px] text-muted-foreground md:text-[15px]">
							Checked {checked} of {tracked.length} courses
							<span className="hidden md:inline"> near {placeLabel}</span>
						</p>
					</div>
					<div className="w-full md:w-[38%]">
						<div
							className="h-1.5 overflow-hidden rounded-full bg-track"
							role="progressbar"
							aria-label="Courses checked"
							aria-valuemin={0}
							aria-valuemax={tracked.length}
							aria-valuenow={checked}
						>
							<div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
						</div>
					</div>
				</div>
				<div className="-mb-2 flex justify-end">{detailsToggle}</div>
				{showDetails && (
					<CourseProgress
						courses={courses}
						statuses={statuses}
						counts={counts}
						pending={pending}
						hiddenKeys={hiddenKeys}
						onToggle={onToggleCourse}
					/>
				)}
			</div>

			<FilterChips filters={filters} onChange={onFiltersChange} />

			{waitingForFirst ? (
				isDesktop ? (
					<TeeTimeTableSkeleton />
				) : (
					<div className="min-h-0 flex-1 overflow-hidden">
						<TeeTimeCardsSkeleton />
					</div>
				)
			) : shown === 0 && !pending ? (
				<EmptyResults
					filtered={totalFound > 0}
					onClearFilters={() => onFiltersChange({ ...DEFAULT_FILTERS, sort: filters.sort })}
					onEdit={onEdit}
				/>
			) : isDesktop ? (
				<TeeTimeTable ref={listRef} teeTimes={teeTimes} courseMeta={courseMeta} />
			) : (
				<div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl">
					<TeeTimeCards teeTimes={teeTimes} courseMeta={courseMeta} />
				</div>
			)}
		</div>
	);
}

function EmptyResults({ filtered, onClearFilters, onEdit }: { filtered: boolean; onClearFilters: () => void; onEdit: () => void }) {
	return (
		<div className="rounded-2xl border border-dashed border-neutral-300 bg-white px-6 py-10 text-center">
			<p className="text-[17px] font-semibold">{filtered ? "No tee times match your filters" : "No tee times found"}</p>
			<p className="mt-1 text-[15px] text-muted-foreground">
				{filtered ? "Try a wider time or price range." : "Try another date or a bigger circle."}
			</p>
			<button
				type="button"
				onClick={filtered ? onClearFilters : onEdit}
				className="mt-4 h-11 rounded-xl border-[1.5px] border-primary px-4 text-[15px] font-semibold text-primary hover:bg-primary-tint"
			>
				{filtered ? "Clear filters" : "Change search"}
			</button>
		</div>
	);
}
