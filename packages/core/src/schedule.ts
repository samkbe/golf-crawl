import { formatInTimeZone } from "date-fns-tz";

export type RefreshProfile = "standard" | "expensive";

/** How many local dates ahead we keep fresh: today plus 13. */
export const HORIZON_DAYS = 14;

const MIN = 60_000;
const HOUR = 60 * MIN;

/** [last day offset (inclusive), refresh interval]. Sooner dates change faster and matter more. */
const TIERS: Record<RefreshProfile, [maxDayOffset: number, intervalMs: number][]> = {
	standard: [
		[1, 15 * MIN],
		[6, HOUR],
		[13, 6 * HOUR],
	],
	expensive: [
		[1, 30 * MIN],
		[6, 3 * HOUR],
		[13, 12 * HOUR],
	],
};

/** Refresh interval for a date `dayOffset` days after the course's local today; undefined outside the horizon. */
export function refreshIntervalMs(profile: RefreshProfile, dayOffset: number): number | undefined {
	if (dayOffset < 0) return undefined;
	return TIERS[profile].find(([maxDay]) => dayOffset <= maxDay)?.[1];
}

/** The longest interval any tier uses; how far back the planner needs to look. */
export const MAX_REFRESH_INTERVAL_MS = Math.max(...Object.values(TIERS).flatMap((t) => t.map(([, ms]) => ms)));

/** Today's date (YYYY-MM-DD) in `timezone`. */
export function localToday(timezone: string, now: Date = new Date()): string {
	return formatInTimeZone(now, timezone, "yyyy-MM-dd");
}

/** Adds whole days to a YYYY-MM-DD date. Pure calendar arithmetic, no time zones involved. */
export function addDays(localDate: string, days: number): string {
	const d = new Date(`${localDate}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to`, both YYYY-MM-DD. */
export function dayDiff(from: string, to: string): number {
	return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** The HORIZON_DAYS local dates starting today in `timezone`. */
export function horizonDates(timezone: string, now: Date = new Date()): string[] {
	const today = localToday(timezone, now);
	return Array.from({ length: HORIZON_DAYS }, (_, i) => addDays(today, i));
}
