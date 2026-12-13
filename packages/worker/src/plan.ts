import { HORIZON_DAYS, addDays, getAdapter, isQuietHours, localToday, refreshIntervalMs, type Vendor } from "@golf-crawl/core";
import type { RefreshProfile } from "@golf-crawl/core";

export type PlanTarget = { id: string; vendor: Vendor; timezone: string; refreshProfile: RefreshProfile };

export type DueJob = { targetId: string; vendor: Vendor; localDate: string; dayOffset: number };

/** Cron fires roughly every minute; without slack a 15-minute interval would drift to 16. */
const SLACK_MS = 45_000;

/**
 * Decides which (target, date) pairs need a scrape now. A pair is due when its last attempt,
 * successful or not, is older than its tier's interval. Counting failures too means a broken
 * target is retried on the normal cadence instead of every minute. Overnight in the course's
 * time zone (QUIET_HOURS) the intervals stretch, so fewer requests go out while nobody books.
 *
 * Sorted soonest date first, so today's tee times jump the queue when a vendor is backed up.
 */
export function planDue(targets: PlanTarget[], lastAttemptAt: Map<string, Date>, now: Date = new Date()): DueJob[] {
	const due: DueJob[] = [];
	for (const target of targets) {
		if (!getAdapter(target.vendor)) continue; // Still scraped by the Next app (Club Prophet, Golf ATX, GolfWithAccess).
		const today = localToday(target.timezone, now);
		const quiet = isQuietHours(target.timezone, now);
		for (let dayOffset = 0; dayOffset < HORIZON_DAYS; dayOffset++) {
			const interval = refreshIntervalMs(target.refreshProfile, dayOffset, { quiet });
			if (interval === undefined) continue;
			const localDate = addDays(today, dayOffset);
			const last = lastAttemptAt.get(`${target.id}|${localDate}`);
			if (last && now.getTime() - last.getTime() < interval - SLACK_MS) continue;
			due.push({ targetId: target.id, vendor: target.vendor, localDate, dayOffset });
		}
	}
	return due.sort((a, b) => a.dayOffset - b.dayOffset);
}
