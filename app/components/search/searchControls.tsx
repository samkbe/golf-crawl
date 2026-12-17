"use client";
// Everything under the map: radius slider, "When" date chips, the courses row
// (or the "no courses here yet" card), and the Find button.
// The same component sits in the phone's bottom sheet and the desktop's left card.
//
// Phones get a shorter version: no radius slider (drag the circle's handle instead),
// "When" as one dropdown row, and the whole panel can collapse to a one-line summary
// so the map gets the room. The Find button is always there. These differences are
// CSS-only (md: classes), so the first paint matches on every screen size.

import { useState, type ReactNode } from "react";
import { isSameDay } from "date-fns";
import { CalendarIcon, CheckIcon, ChevronDownIcon, ChevronRightIcon, ChevronUpIcon, MapPinIcon } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MAX_RADIUS_MILES, MIN_RADIUS_MILES } from "@/app/data/locations";
import { chipDate, matchingQuickDate, quickDates, shortDate } from "@/app/lib/dates";
import { cn } from "@/lib/utils";

const chip =
	"flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border bg-white px-3 text-[15px] transition-colors hover:bg-neutral-50 aria-pressed:border-primary aria-pressed:bg-primary-tint aria-pressed:font-medium aria-pressed:text-primary";

export type DatePickerSlot = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** On desktop the calendar opens in a popover under "Other"; on phones the parent shows a sheet. */
	inPopover: boolean;
	content: ReactNode;
};

export function SearchControls({
	radiusMiles,
	onRadiusChange,
	placeLabel,
	date,
	onPickDate,
	datePicker,
	inRangeCount,
	selectedCount,
	onOpenCourses,
	emptyCity,
	onShowAustin,
	onFind,
	today,
	collapsed,
	onExpand,
}: {
	radiusMiles: number;
	onRadiusChange: (miles: number) => void;
	/** "Austin", or "the pin" once the circle has been moved off a preset city. */
	placeLabel: string;
	date: Date | undefined;
	onPickDate: (date: Date) => void;
	datePicker: DatePickerSlot;
	inRangeCount: number;
	selectedCount: number;
	onOpenCourses: () => void;
	/** Set when the circle holds no courses: the city's name for the empty card. */
	emptyCity: string | null;
	onShowAustin: () => void;
	onFind: () => void;
	/** The user's "now", or undefined before the page has mounted (dates depend on their clock). */
	today: Date | undefined;
	/** Phones: the panel is minimized to a summary line and the Find button. */
	collapsed: boolean;
	onExpand: () => void;
}) {
	const [whenMenuOpen, setWhenMenuOpen] = useState(false);
	const chips = today ? quickDates(today) : [];
	const matched = today ? matchingQuickDate(date, today) : undefined;
	const otherDate = date && !matched ? date : undefined;

	const otherChip = (
		<button
			type="button"
			aria-pressed={Boolean(otherDate)}
			aria-haspopup="dialog"
			onClick={datePicker.inPopover ? undefined : () => datePicker.onOpenChange(true)}
			className={cn(chip, "flex-1")}
		>
			<CalendarIcon className="size-[18px]" />
			{otherDate ? chipDate(otherDate) : "Other"}
		</button>
	);

	const noCourses = inRangeCount === 0;
	const noneTicked = !noCourses && selectedCount === 0;
	const dateLabel = matched ? matched.label : date ? shortDate(date) : undefined;
	// Phones hide these while the panel is collapsed; desktop always shows them.
	const expandedOnly = collapsed ? "hidden md:flex" : "flex";

	// Phones: "When" as a single row that opens a short list.
	const whenDropdown = (
		<Popover open={whenMenuOpen} onOpenChange={setWhenMenuOpen}>
			<PopoverTrigger asChild>
				<button
					type="button"
					className={cn(
						"min-h-14 items-center gap-3 rounded-2xl bg-background px-4 py-3 text-left transition-colors hover:bg-neutral-100 md:hidden",
						expandedOnly
					)}
				>
					<CalendarIcon className="size-5 shrink-0 text-primary" />
					<span className="flex-1 text-[17px]">
						<span className="text-muted-foreground">When </span>
						<span className="font-medium">{dateLabel ?? "Pick a day"}</span>
					</span>
					<ChevronDownIcon className="size-5 text-muted-foreground" />
				</button>
			</PopoverTrigger>
			<PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-1.5">
				<div role="listbox" aria-label="Date">
					{chips.map((c) => {
						const selected = Boolean(date && isSameDay(c.date, date));
						return (
							<button
								key={c.id}
								type="button"
								role="option"
								aria-selected={selected}
								onClick={() => {
									onPickDate(c.date);
									setWhenMenuOpen(false);
								}}
								className="flex h-12 w-full items-center justify-between rounded-lg px-3 text-[17px] outline-none hover:bg-neutral-100 focus-visible:bg-neutral-100"
							>
								{c.label === chipDate(c.date) ? shortDate(c.date) : c.label}
								{selected && <CheckIcon className="size-5 text-primary" />}
							</button>
						);
					})}
					<div className="my-1 border-t" />
					<button
						type="button"
						onClick={() => {
							setWhenMenuOpen(false);
							datePicker.onOpenChange(true);
						}}
						className="flex h-12 w-full items-center justify-between rounded-lg px-3 text-[17px] outline-none hover:bg-neutral-100 focus-visible:bg-neutral-100"
					>
						<span className="flex items-center gap-2">
							<CalendarIcon className="size-[18px]" />
							{otherDate ? shortDate(otherDate) : "Pick a date…"}
						</span>
						{otherDate && <CheckIcon className="size-5 text-primary" />}
					</button>
				</div>
			</PopoverContent>
		</Popover>
	);

	return (
		<div className="flex flex-col gap-4 md:gap-6">
			{/* Phones, collapsed: one line saying what will be searched; tap to open the panel. */}
			{collapsed && (
				<button
					type="button"
					onClick={onExpand}
					className="flex min-h-12 items-center gap-2 rounded-2xl bg-background px-4 py-2.5 text-left text-[17px] md:hidden"
				>
					<span className="flex-1 truncate">
						<span className="font-medium">{dateLabel ?? "Pick a day"}</span>
						{!noCourses && (
							<span className="text-muted-foreground">
								{" "}
								· {selectedCount} {selectedCount === 1 ? "course" : "courses"}
							</span>
						)}
					</span>
					<span className="flex items-center gap-1 text-[15px] font-medium text-primary">
						Change <ChevronUpIcon className="size-4" />
					</span>
				</button>
			)}

			<div className="hidden md:block">
				<div className="mb-4 flex items-baseline justify-between gap-3">
					<p className="text-[17px]">
						Within <span className="font-bold">{radiusMiles} miles</span> of {placeLabel}
					</p>
					<span className="shrink-0 text-[13px] text-muted-foreground">
						{MIN_RADIUS_MILES} – {MAX_RADIUS_MILES} mi
					</span>
				</div>
				<Slider
					min={MIN_RADIUS_MILES}
					max={MAX_RADIUS_MILES}
					step={1}
					value={[radiusMiles]}
					onValueChange={(v) => onRadiusChange(v[0])}
					aria-label="Search radius in miles"
				/>
			</div>

			{whenDropdown}

			<div className="hidden md:block">
				<p className="mb-2.5 text-[15px] text-muted-foreground">When</p>
				<div className="flex gap-2" role="group" aria-label="Date">
					{chips.map((c) => (
						<button
							key={c.id}
							type="button"
							aria-pressed={Boolean(date && isSameDay(c.date, date))}
							onClick={() => onPickDate(c.date)}
							className={cn(chip, "flex-auto")}
						>
							{c.label}
						</button>
					))}
					{datePicker.inPopover ? (
						<Popover open={datePicker.open} onOpenChange={datePicker.onOpenChange}>
							<PopoverTrigger asChild>{otherChip}</PopoverTrigger>
							<PopoverContent align="end" className="w-auto p-0">
								{datePicker.content}
							</PopoverContent>
						</Popover>
					) : (
						otherChip
					)}
				</div>
			</div>

			{noCourses ? (
				<NoCoursesHere city={emptyCity} onShowAustin={onShowAustin} className={expandedOnly} />
			) : (
				<button
					type="button"
					onClick={onOpenCourses}
					className={cn(
						"min-h-14 items-center gap-3 rounded-2xl bg-background px-4 py-3 text-left transition-colors hover:bg-neutral-100",
						expandedOnly
					)}
				>
					<span className="flex h-9 min-w-9 items-center justify-center rounded-full bg-primary px-2 text-[15px] font-bold text-primary-foreground">
						{selectedCount}
					</span>
					<span className="flex-1 text-[17px] font-medium">
						{selectedCount === inRangeCount ? "" : `of ${inRangeCount} `}
						{inRangeCount === 1 ? "course" : "courses"} in range
					</span>
					<span className="flex items-center gap-1 text-[15px] font-medium text-primary">
						Edit <ChevronRightIcon className="size-4" />
					</span>
				</button>
			)}

			<button
				type="button"
				onClick={onFind}
				disabled={noCourses || noneTicked}
				className="h-14 w-full rounded-xl bg-primary text-[17px] font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary-hover disabled:bg-neutral-200 disabled:text-neutral-500 disabled:shadow-none"
			>
				{noCourses ? "No courses in this circle" : noneTicked ? "Tick at least one course" : "Find tee times"}
			</button>
		</div>
	);
}

// Shown when the circle holds no courses (Dallas and the other cities, for now).
function NoCoursesHere({
	city,
	onShowAustin,
	className,
}: {
	city: string | null;
	onShowAustin: () => void;
	className?: string;
}) {
	return (
		<div className={cn("gap-3 rounded-2xl border border-dashed border-neutral-300 bg-background p-4", className)}>
			<MapPinIcon className="mt-0.5 size-5 shrink-0 text-primary" />
			<div className="text-[15px]">
				<p className="text-[17px] font-semibold">{city ? `No ${city} courses yet` : "No courses here yet"}</p>
				<p className="mt-1 text-muted-foreground">
					We only check Austin-area courses right now. More Texas cities are on the way.
				</p>
				<button type="button" onClick={onShowAustin} className="mt-2 font-semibold text-primary underline underline-offset-2">
					Show Austin instead
				</button>
			</div>
		</div>
	);
}
