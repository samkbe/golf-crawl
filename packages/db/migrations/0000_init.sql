CREATE TYPE "public"."refresh_profile" AS ENUM('standard', 'expensive');--> statement-breakpoint
CREATE TYPE "public"."run_status" AS ENUM('ok', 'blocked', 'http', 'timeout', 'schema', 'config');--> statement-breakpoint
CREATE TYPE "public"."target_status" AS ENUM('pending', 'active', 'paused');--> statement-breakpoint
CREATE TYPE "public"."vendor" AS ENUM('foreup', 'teeitup', 'golfback', 'golfwithaccess', 'golfatx', 'clubprophet', 'ezlinks', 'chronogolf');--> statement-breakpoint
CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_id" uuid NOT NULL,
	"vendor_course_key" text,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"city" text,
	"state" text,
	"lat" double precision,
	"lng" double precision,
	"booking_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "courses_slug_unique" UNIQUE("slug"),
	CONSTRAINT "courses_target_course_key" UNIQUE NULLS NOT DISTINCT("target_id","vendor_course_key")
);
--> statement-breakpoint
CREATE TABLE "fetch_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vendor" "vendor" NOT NULL,
	"config" jsonb NOT NULL,
	"timezone" text NOT NULL,
	"status" "target_status" DEFAULT 'pending' NOT NULL,
	"refresh_profile" "refresh_profile" DEFAULT 'standard' NOT NULL,
	"last_success_at" timestamp with time zone,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scrape_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"duration_ms" integer,
	"status" "run_status" NOT NULL,
	"attempts" smallint DEFAULT 1 NOT NULL,
	"result_count" integer,
	"error_message" text
);
--> statement-breakpoint
CREATE TABLE "tee_times" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"course_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"holes" smallint,
	"min_players" smallint NOT NULL,
	"max_players" smallint NOT NULL,
	"price_cents" integer,
	"booking_url" text,
	"run_id" uuid NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tee_times_course_start_holes_key" UNIQUE NULLS NOT DISTINCT("course_id","starts_at","holes")
);
--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_target_id_fetch_targets_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."fetch_targets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrape_runs" ADD CONSTRAINT "scrape_runs_target_id_fetch_targets_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."fetch_targets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tee_times" ADD CONSTRAINT "tee_times_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tee_times" ADD CONSTRAINT "tee_times_run_id_scrape_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."scrape_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fetch_targets_vendor_config_key" ON "fetch_targets" USING btree ("vendor","config");--> statement-breakpoint
CREATE INDEX "fetch_targets_status_idx" ON "fetch_targets" USING btree ("status");--> statement-breakpoint
CREATE INDEX "scrape_runs_target_started_idx" ON "scrape_runs" USING btree ("target_id","started_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "scrape_runs_status_started_idx" ON "scrape_runs" USING btree ("status","started_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "tee_times_date_course_start_idx" ON "tee_times" USING btree ("local_date","course_id","starts_at");