// Filtering and sorting the tee times in the results, shared by the phone cards
// and the desktop table. Pure functions so they're easy to test.

import type { TeeTime } from "@/app/types";

export const TIME_MIN = 5 * 60; // 5 AM, in minutes after midnight
export const TIME_MAX = 21 * 60; // 9 PM
export const PRICE_MIN = 0;
export const PRICE_MAX = 300;
export const PLAYERS_MIN = 1;
export const PLAYERS_MAX = 4;

export type SortBy = "time" | "price" | "distance";

export type Filters = {
	/** Start time window, minutes after midnight in Austin. */
	time: [number, number];
	/** Dollars. Tee times without a price only show while this is the full range. */
	price: [number, number];
	/** Open spots. */
	players: [number, number];
	sort: SortBy;
};

export const DEFAULT_FILTERS: Filters = {
	time: [TIME_MIN, TIME_MAX],
	price: [PRICE_MIN, PRICE_MAX],
	players: [PLAYERS_MIN, PLAYERS_MAX],
	sort: "time",
};

/** Tee times are in Austin, so filter on Austin's clock whatever the viewer's time zone. */
export function austinMinutes(date: Date): number {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "America/Chicago",
		hour: "numeric",
		minute: "2-digit",
		hourCycle: "h23",
	}).formatToParts(date);
	const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
	const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
	return hour * 60 + minute;
}

/** "6:50 AM" in Austin time. */
export function austinTime(date: Date): string {
	return new Intl.DateTimeFormat("en-US", {
		timeZone: "America/Chicago",
		hour: "numeric",
		minute: "2-digit",
	}).format(date);
}

const austinDay = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" });

/** "as of 2:15 PM" in Austin time, with the day when it isn't today ("as of Dec 14, 2:15 PM"). */
export function asOfLabel(asOf: Date, now = new Date()): string {
	const day = austinDay.format(asOf);
	return day === austinDay.format(now) ? `as of ${austinTime(asOf)}` : `as of ${day}, ${austinTime(asOf)}`;
}

/** Vendors send open spots as text ("4", "2-4", "1 player"); the first number counts. */
export function openSpots(value: unknown): number {
	const n = parseInt(String(value ?? "").trim(), 10);
	return Number.isNaN(n) ? 0 : n;
}

const isFull = (range: [number, number], min: number, max: number) => range[0] <= min && range[1] >= max;

export function applyFilters(
	teeTimes: TeeTime[],
	filters: Filters,
	milesByCourse: Record<string, number> = {}
): TeeTime[] {
	const anyPrice = isFull(filters.price, PRICE_MIN, PRICE_MAX);
	const miles = (t: TeeTime) => (t.courseKey ? (milesByCourse[t.courseKey] ?? Infinity) : Infinity);
	const time = (t: TeeTime) => new Date(t.date).getTime();

	const kept = teeTimes.filter((t) => {
		const minutes = austinMinutes(new Date(t.date));
		if (minutes < filters.time[0] || minutes > filters.time[1]) return false;
		const spots = openSpots(t.openSlots);
		if (spots < filters.players[0] || spots > filters.players[1]) return false;
		if (!anyPrice) {
			if (typeof t.price !== "number") return false;
			if (t.price < filters.price[0] || t.price > filters.price[1]) return false;
		}
		return true;
	});

	const byTime = (a: TeeTime, b: TeeTime) => time(a) - time(b);
	const compare: Record<SortBy, (a: TeeTime, b: TeeTime) => number> = {
		time: byTime,
		// Tee times without a price go last.
		price: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || byTime(a, b),
		distance: (a, b) => miles(a) - miles(b) || byTime(a, b),
	};
	return kept.sort(compare[filters.sort]);
}

/** "6 AM", "6:30 AM" */
export function minutesLabel(minutes: number): string {
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	const period = h >= 12 && h < 24 ? "PM" : "AM";
	const h12 = h % 12 || 12;
	return m === 0 ? `${h12} ${period}` : `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

// Chip labels: short enough to fit a phone chip, and specific when a filter is on.

export function timeChipLabel([from, to]: [number, number]): string {
	if (from <= TIME_MIN && to >= TIME_MAX) return "Any time";
	if (from <= TIME_MIN) return `Before ${minutesLabel(to)}`;
	if (to >= TIME_MAX) return `After ${minutesLabel(from)}`;
	return `${minutesLabel(from)} – ${minutesLabel(to)}`;
}

export function priceChipLabel([from, to]: [number, number]): string {
	if (from <= PRICE_MIN && to >= PRICE_MAX) return "Any price";
	if (from <= PRICE_MIN) return `Under $${to}`;
	if (to >= PRICE_MAX) return `$${from}+`;
	return `$${from} – $${to}`;
}

export function playersChipLabel([from, to]: [number, number]): string {
	if (from <= PLAYERS_MIN && to >= PLAYERS_MAX) return "Any players";
	if (to >= PLAYERS_MAX) return `${from}+ players`;
	if (from === to) return `${from} ${from === 1 ? "player" : "players"}`;
	return `${from}–${to} players`;
}

export const SORT_LABELS: Record<SortBy, string> = {
	time: "Earliest first",
	price: "Cheapest first",
	distance: "Closest first",
};

export const isTimeActive = (f: Filters) => !isFull(f.time, TIME_MIN, TIME_MAX);
export const isPriceActive = (f: Filters) => !isFull(f.price, PRICE_MIN, PRICE_MAX);
export const isPlayersActive = (f: Filters) => !isFull(f.players, PLAYERS_MIN, PLAYERS_MAX);
export const isSortActive = (f: Filters) => f.sort !== "time";
