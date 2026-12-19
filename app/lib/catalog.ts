import "server-only";
// The site's course list, read from the database (active courses with coordinates).
// Cached for a few minutes: courses change rarely, and every page and search needs them.

import { unstable_cache } from "next/cache";
import { listCourses } from "@golf-crawl/db";
import type { CourseLocation, StateCode } from "@/app/data/locations";
import { getDb } from "@/app/lib/db";

/** Lets a course marked active (or pending) show up (or disappear) within this long. */
const CATALOG_TTL_SECONDS = 300;

export const getCourseCatalog = unstable_cache(
	async (): Promise<CourseLocation[]> => {
		if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set: the course list lives in Postgres");
		const rows = await listCourses(getDb());
		return rows.map((c) => ({
			key: c.slug,
			title: c.name,
			city: c.city ?? "",
			state: (c.state ?? "TX") as StateCode,
			lat: c.lat,
			lng: c.lng,
		}));
	},
	["course-catalog"],
	{ revalidate: CATALOG_TTL_SECONDS, tags: ["courses"] }
);
