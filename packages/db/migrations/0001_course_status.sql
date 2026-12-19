CREATE TYPE "public"."course_status" AS ENUM('pending', 'active');--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "status" "course_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
-- Every course in the database before this column existed is already shown on the site.
UPDATE "courses" SET "status" = 'active';
