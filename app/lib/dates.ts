// Dates for the search: the "When" chips, the date URL param, and display labels.
//
// Dates are plain calendar days in the user's local time (all courses are in
// Austin today). The URL stores them as YYYY-MM-DD.

import { addDays, format, isSameDay, parse, startOfDay } from "date-fns";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function toIsoDate(date: Date): string {
	return format(date, "yyyy-MM-dd");
}

/**
 * The `date` URL param as a day: "today", "tomorrow" or YYYY-MM-DD.
 * Undefined when missing, malformed or in the past.
 */
export function resolveDateParam(param: string | null | undefined, now = new Date()): Date | undefined {
	if (!param) return undefined;
	const today = startOfDay(now);
	let date: Date;
	if (param === "today") date = today;
	else if (param === "tomorrow") date = addDays(today, 1);
	else if (ISO_DATE.test(param)) date = parse(param, "yyyy-MM-dd", today);
	else return undefined;
	if (isNaN(date.getTime()) || date < today) return undefined;
	return date;
}

/** The first Saturday after tomorrow, so the three quick chips never repeat a day. */
export function upcomingSaturday(now = new Date()): Date {
	const dayAfterTomorrow = addDays(startOfDay(now), 2);
	const daysUntilSaturday = (6 - dayAfterTomorrow.getDay() + 7) % 7;
	return addDays(dayAfterTomorrow, daysUntilSaturday);
}

export type DateChip = { id: "today" | "tomorrow" | "saturday"; label: string; date: Date };

/** Today, Tomorrow and the upcoming Saturday ("Sat 19"). */
export function quickDates(now = new Date()): DateChip[] {
	const today = startOfDay(now);
	const saturday = upcomingSaturday(now);
	return [
		{ id: "today", label: "Today", date: today },
		{ id: "tomorrow", label: "Tomorrow", date: addDays(today, 1) },
		{ id: "saturday", label: format(saturday, "EEE d"), date: saturday },
	];
}

/** Which quick chip a date matches, if any. */
export function matchingQuickDate(date: Date | undefined, now = new Date()): DateChip | undefined {
	if (!date) return undefined;
	return quickDates(now).find((chip) => isSameDay(chip.date, date));
}

/** "Saturday, Dec 19" */
export function longDate(date: Date): string {
	return format(date, "EEEE, MMM d");
}

/** "Sat, Dec 19" */
export function shortDate(date: Date): string {
	return format(date, "EEE, MMM d");
}

/** "Wed 23": the "Other" chip's label once a date that isn't a quick chip is picked. */
export function chipDate(date: Date): string {
	return format(date, "EEE d");
}
