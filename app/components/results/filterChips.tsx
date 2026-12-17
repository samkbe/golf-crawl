"use client";
// Time, price, players and sort chips. Each opens a popover with the matching
// slider (the same ranges as before); an active chip uses the primary tint.

import type { ReactNode } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import {
	DEFAULT_FILTERS,
	PLAYERS_MAX,
	PLAYERS_MIN,
	PRICE_MAX,
	PRICE_MIN,
	SORT_LABELS,
	TIME_MAX,
	TIME_MIN,
	isPlayersActive,
	isPriceActive,
	isSortActive,
	isTimeActive,
	minutesLabel,
	playersChipLabel,
	priceChipLabel,
	timeChipLabel,
	type Filters,
	type SortBy,
} from "@/app/lib/teeTimeFilters";
import { cn } from "@/lib/utils";

export function FilterChips({ filters, onChange }: { filters: Filters; onChange: (filters: Filters) => void }) {
	const set = <K extends keyof Filters>(key: K, value: Filters[K]) => onChange({ ...filters, [key]: value });

	return (
		<div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
			<FilterChip label={timeChipLabel(filters.time)} active={isTimeActive(filters)}>
				<RangeFilter
					title="Tee time"
					value={filters.time}
					min={TIME_MIN}
					max={TIME_MAX}
					step={30}
					format={(r) => `${minutesLabel(r[0])} – ${minutesLabel(r[1])}`}
					onChange={(r) => set("time", r)}
					onReset={() => set("time", DEFAULT_FILTERS.time)}
				/>
			</FilterChip>
			<FilterChip label={priceChipLabel(filters.price)} active={isPriceActive(filters)}>
				<RangeFilter
					title="Price"
					value={filters.price}
					min={PRICE_MIN}
					max={PRICE_MAX}
					step={5}
					format={(r) => `$${r[0]} – $${r[1]}${r[1] >= PRICE_MAX ? "+" : ""}`}
					onChange={(r) => set("price", r)}
					onReset={() => set("price", DEFAULT_FILTERS.price)}
				/>
			</FilterChip>
			<FilterChip label={playersChipLabel(filters.players)} active={isPlayersActive(filters)}>
				<RangeFilter
					title="Open spots"
					value={filters.players}
					min={PLAYERS_MIN}
					max={PLAYERS_MAX}
					step={1}
					format={(r) => (r[0] === r[1] ? `${r[0]}` : `${r[0]} – ${r[1]}`)}
					onChange={(r) => set("players", r)}
					onReset={() => set("players", DEFAULT_FILTERS.players)}
				/>
			</FilterChip>
			<FilterChip label={SORT_LABELS[filters.sort]} active={isSortActive(filters)}>
				<div className="flex flex-col">
					<p className="px-2 pb-2 text-[13px] font-medium text-muted-foreground">Sort by</p>
					{(Object.keys(SORT_LABELS) as SortBy[]).map((sort) => (
						<button
							key={sort}
							type="button"
							onClick={() => set("sort", sort)}
							className="flex h-11 items-center justify-between rounded-md px-2 text-left text-[15px] hover:bg-neutral-100"
						>
							{SORT_LABELS[sort]}
							{filters.sort === sort && <CheckIcon className="size-4 text-primary" />}
						</button>
					))}
				</div>
			</FilterChip>
		</div>
	);
}

function FilterChip({ label, active, children }: { label: string; active: boolean; children: ReactNode }) {
	return (
		<Popover>
			<PopoverTrigger
				className={cn(
					"flex h-11 shrink-0 items-center gap-1.5 rounded-full border bg-white px-4 text-[15px] font-medium transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
					active && "border-primary bg-primary-tint text-primary hover:bg-primary-tint"
				)}
			>
				{label}
				<ChevronDownIcon className="size-4" />
			</PopoverTrigger>
			<PopoverContent align="start" className="w-72 p-3">
				{children}
			</PopoverContent>
		</Popover>
	);
}

function RangeFilter({
	title,
	value,
	min,
	max,
	step,
	format,
	onChange,
	onReset,
}: {
	title: string;
	value: [number, number];
	min: number;
	max: number;
	step: number;
	format: (range: [number, number]) => string;
	onChange: (range: [number, number]) => void;
	onReset: () => void;
}) {
	const isDefault = value[0] <= min && value[1] >= max;
	return (
		<div className="px-1">
			<div className="mb-4 flex items-baseline justify-between">
				<p className="text-[15px] font-semibold">{title}</p>
				<button
					type="button"
					onClick={onReset}
					disabled={isDefault}
					className="text-[13px] font-medium text-primary disabled:invisible"
				>
					Reset
				</button>
			</div>
			<Slider
				min={min}
				max={max}
				step={step}
				value={value}
				onValueChange={(v) => onChange([v[0], v[1]])}
				aria-label={title}
			/>
			<p className="mt-3 text-[15px] text-muted-foreground">{format(value)}</p>
		</div>
	);
}
