ALTER TABLE "courses" ADD COLUMN "source_id" text;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_source_id_unique" UNIQUE("source_id");