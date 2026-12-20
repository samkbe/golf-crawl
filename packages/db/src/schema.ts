import { VENDORS } from "@golf-crawl/core";
import { sql } from "drizzle-orm";
import {
	bigserial,
	date,
	doublePrecision,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	smallint,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";

export const vendorEnum = pgEnum("vendor", VENDORS);
export const targetStatusEnum = pgEnum("target_status", ["pending", "active", "paused"]);
/** standard: plain HTTP vendors. expensive: browser or proxy vendors, refreshed less often. */
export const refreshProfileEnum = pgEnum("refresh_profile", ["standard", "expensive"]);
export const runStatusEnum = pgEnum("run_status", ["ok", "blocked", "http", "timeout", "schema", "config"]);
/**
 * Whether a course is shown on the site. pending: added (e.g. by onboarding) but not yet
 * checked, so hidden. active: listed in search. Separate from fetch_targets.status, which
 * only decides whether the worker scrapes the booking site.
 */
export const courseStatusEnum = pgEnum("course_status", ["pending", "active"]);

const timestamps = {
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date()),
};

/** The unit we scrape: one vendor request per target per date. */
export const fetchTargets = pgTable(
	"fetch_targets",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		vendor: vendorEnum("vendor").notNull(),
		/** Validated by the vendor adapter's configSchema. */
		config: jsonb("config").notNull(),
		timezone: text("timezone").notNull(),
		status: targetStatusEnum("status").notNull().default("pending"),
		refreshProfile: refreshProfileEnum("refresh_profile").notNull().default("standard"),
		lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
		consecutiveFailures: integer("consecutive_failures").notNull().default(0),
		...timestamps,
	},
	(t) => [uniqueIndex("fetch_targets_vendor_config_key").on(t.vendor, t.config), index("fetch_targets_status_idx").on(t.status)]
);

/** What users see. One target can map to several courses (e.g. Golf ATX). */
export const courses = pgTable(
	"courses",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		targetId: uuid("target_id")
			.notNull()
			.references(() => fetchTargets.id, { onDelete: "cascade" }),
		/** Matches ParsedTeeTime.courseKey; null when the target has a single course. */
		vendorCourseKey: text("vendor_course_key"),
		/** Stable public identifier, also the key the current UI uses (e.g. "riverside"). */
		slug: text("slug").notNull().unique(),
		name: text("name").notNull(),
		city: text("city"),
		state: text("state"),
		lat: doublePrecision("lat"),
		lng: doublePrecision("lng"),
		bookingUrl: text("booking_url"),
		/**
		 * The course's ID in the onboarding source list (an Overture Maps place ID), so
		 * re-running onboarding updates a course instead of adding it twice.
		 */
		sourceId: text("source_id").unique(),
		status: courseStatusEnum("status").notNull().default("pending"),
		...timestamps,
	},
	(t) => [unique("courses_target_course_key").on(t.targetId, t.vendorCourseKey).nullsNotDistinct()]
);

/** One row per scrape attempt sequence; the basis for freshness and health metrics. */
export const scrapeRuns = pgTable(
	"scrape_runs",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		targetId: uuid("target_id")
			.notNull()
			.references(() => fetchTargets.id, { onDelete: "cascade" }),
		localDate: date("local_date").notNull(),
		startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
		durationMs: integer("duration_ms"),
		status: runStatusEnum("status").notNull(),
		attempts: smallint("attempts").notNull().default(1),
		resultCount: integer("result_count"),
		errorMessage: text("error_message"),
	},
	(t) => [
		index("scrape_runs_target_started_idx").on(t.targetId, t.startedAt.desc()),
		index("scrape_runs_status_started_idx").on(t.status, t.startedAt.desc()),
	]
);

/** Current snapshot: each successful run replaces a target's rows for its date. */
export const teeTimes = pgTable(
	"tee_times",
	{
		id: bigserial("id", { mode: "number" }).primaryKey(),
		courseId: uuid("course_id")
			.notNull()
			.references(() => courses.id, { onDelete: "cascade" }),
		localDate: date("local_date").notNull(),
		startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
		holes: smallint("holes"),
		minPlayers: smallint("min_players").notNull(),
		maxPlayers: smallint("max_players").notNull(),
		priceCents: integer("price_cents"),
		bookingUrl: text("booking_url"),
		runId: uuid("run_id")
			.notNull()
			.references(() => scrapeRuns.id, { onDelete: "cascade" }),
		seenAt: timestamp("seen_at", { withTimezone: true }).notNull().default(sql`now()`),
	},
	(t) => [
		unique("tee_times_course_start_holes_key").on(t.courseId, t.startsAt, t.holes).nullsNotDistinct(),
		index("tee_times_date_course_start_idx").on(t.localDate, t.courseId, t.startsAt),
	]
);
