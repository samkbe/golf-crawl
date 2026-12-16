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
		[6, 2 * HOUR],
		[13, 6 * HOUR],
	],
	expensive: [
		[1, 30 * MIN],
		[6, 3 * HOUR],
		[13, 12 * HOUR],
	],
};

/** Overnight, in the course's local time: [start hour, end hour). Nobody books at 3am. */
export const QUIET_HOURS = [0, 6] as const;
/** Quiet hours stretch each interval by this factor... */
const QUIET_FACTOR = 4;
/** ...up to this, but never shorten one that is already longer (the 6 h and 12 h tiers stay as they are). */
const QUIET_CAP_MS = 4 * HOUR;

/** Whether `now` falls in QUIET_HOURS in `timezone`. */
export function isQuietHours(timezone: string, now: Date = new Date()): boolean {
	const hour = Number(formatInTimeZone(now, timezone, "H"));
	return hour >= QUIET_HOURS[0] && hour < QUIET_HOURS[1];
}

/**
 * Refresh interval for a date `dayOffset` days after the course's local today; undefined outside
 * the horizon. With `quiet`, the overnight interval: 15 min becomes 1 h, 2 h becomes 4 h.
 */
export function refreshIntervalMs(
	profile: RefreshProfile,
	dayOffset: number,
	{ quiet = false }: { quiet?: boolean } = {},
): number | undefined {
	if (dayOffset < 0) return undefined;
	const interval = TIERS[profile].find(([maxDay]) => dayOffset <= maxDay)?.[1];
	if (interval === undefined || !quiet) return interval;
	return Math.max(interval, Math.min(interval * QUIET_FACTOR, QUIET_CAP_MS));
}

/** The longest interval any tier uses, quiet hours included; how far back the planner needs to look. */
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
