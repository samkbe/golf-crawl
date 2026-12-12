export const VENDORS = [
	"foreup",
	"teeitup",
	"golfback",
	"golfwithaccess",
	"golfatx",
	"clubprophet",
	"ezlinks",
	"chronogolf",
] as const;

export type Vendor = (typeof VENDORS)[number];

/** One bookable tee time, normalized across vendors. */
export interface ParsedTeeTime {
	/**
	 * Identifies the course within a fetch target when one target covers several
	 * courses (e.g. Golf ATX). Undefined when the target maps to exactly one course.
	 */
	courseKey?: string;
	startsAt: Date;
	holes: 9 | 18 | null;
	/** Smallest group the tee time can be booked for. */
	minPlayers: number;
	/** Largest group that can still book it (open spots). */
	maxPlayers: number;
	priceCents: number | null;
	bookingUrl: string | null;
}
