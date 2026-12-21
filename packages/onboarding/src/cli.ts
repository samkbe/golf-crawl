/**
 * Course onboarding. Run from the repo root: npm run onboard -w @golf-crawl/onboarding -- <command>
 *
 *   import <source.csv>              Merge the source list into data/texas.csv (keeps research).
 *   probe [ids...] [--metro M] [--limit N]
 *                                    Look for booking links on `todo` courses' websites.
 *   discover [ids...] [--metro M] [--limit N] [--headful]
 *                                    Google Places → course website → click through to the
 *                                    booking page in Chrome → identify the vendor. Needs
 *                                    GOOGLE_PLACES_API. Works on `todo` and `needs_research`.
 *   add [ids...]                     Test-fetch `found` courses and add them as pending.
 *   activate <slug...> [--expensive] Show courses on the site and start scraping them.
 *   summary                          Counts by status (and by metro with --metro).
 *
 * ids are course_ids (tx-0123) or slugs. Commands that touch the database read DATABASE_URL,
 * from the environment or the repo's .env.local.
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createDb } from "@golf-crawl/db";
import { activateCourses } from "./activate";
import { addCourse, liveScrape } from "./add";
import { browseInFreshBrowser } from "./browse";
import { applyDiscovery, bookingKey, discover, type Claims } from "./discover";
import { findPlace } from "./places";
import { completeDetection } from "./resolve";
import { importSourceFile } from "./import";
import { applyProbe, mapLimit, probeWebsite } from "./probe";
import { DEFAULT_PROGRESS_PATH, readProgress, selectRows, STATUSES, update, writeProgress } from "./progress";

function parseArgs(argv: string[]) {
	const positional: string[] = [];
	const flags: Record<string, string | true> = {};
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i]!;
		if (!arg.startsWith("--")) positional.push(arg);
		else if (argv[i + 1] && !argv[i + 1]!.startsWith("--") && ["metro", "limit", "file", "concurrency"].includes(arg.slice(2)))
			flags[arg.slice(2)] = argv[++i]!;
		else flags[arg.slice(2)] = true;
	}
	return { positional, flags };
}

function loadEnv() {
	if (process.env.DATABASE_URL) return;
	const envFile = fileURLToPath(new URL("../../../.env.local", import.meta.url));
	if (existsSync(envFile)) process.loadEnvFile(envFile);
}

const [command = "summary", ...rest] = process.argv.slice(2);
const { positional, flags } = parseArgs(rest);
const file = typeof flags.file === "string" ? flags.file : DEFAULT_PROGRESS_PATH;
const rows = readProgress(file);
const count = (list: { status: string }[]) =>
	Object.fromEntries(STATUSES.map((s) => [s, list.filter((r) => r.status === s).length]).filter(([, n]) => n));

switch (command) {
	case "import": {
		const source = positional[0];
		if (!source) throw new Error("usage: import <source.csv>");
		const merged = importSourceFile(source, rows);
		writeProgress(merged, file);
		console.log(`${merged.length} courses (${merged.length - rows.length} new)`, count(merged));
		break;
	}

	case "probe": {
		let picked = selectRows(rows, positional, ["todo"]).filter((r) => r.website);
		if (typeof flags.metro === "string") picked = picked.filter((r) => r.metro === flags.metro);
		if (typeof flags.limit === "string") picked = picked.slice(0, Number(flags.limit));
		const concurrency = typeof flags.concurrency === "string" ? Number(flags.concurrency) : 6;
		let done = 0;
		await mapLimit(picked, concurrency, async (row) => {
			const status = applyProbe(row, await probeWebsite(row.website));
			console.log(`[${++done}/${picked.length}] ${row.course_id} ${row.name}: ${status} ${row.vendor && `(${row.vendor})`}`);
			if (done % 20 === 0) writeProgress(rows, file); // Keep progress if interrupted.
		});
		writeProgress(rows, file);
		console.log(count(picked));
		break;
	}

	case "discover": {
		loadEnv();
		const apiKey = process.env.GOOGLE_PLACES_API;
		if (!apiKey) throw new Error("GOOGLE_PLACES_API is not set");
		// Even when named, rows already decided (found, added, skipped...) are left alone.
		let picked = selectRows(rows, positional, ["todo", "needs_research"]).filter((r) => r.status === "todo" || r.status === "needs_research");
		if (typeof flags.metro === "string") picked = picked.filter((r) => r.metro === flags.metro);
		if (typeof flags.limit === "string") picked = picked.slice(0, Number(flags.limit));
		const concurrency = typeof flags.concurrency === "string" ? Number(flags.concurrency) : 4;

		// Bookings on the site (seed) and in rows already found or added; places already claimed.
		const { seedTargets } = await import("@golf-crawl/db");
		const claims: Claims = {
			places: new Map(rows.filter((r) => r.place_id && r.status !== "skipped").map((r) => [r.place_id, r.course_id])),
			bookings: new Map([
				...seedTargets.flatMap((t) => t.courses.map((c) => [bookingKey(t.vendor, t.config), c.slug] as [string, string])),
				...rows
					.filter((r) => ["found", "added", "live"].includes(r.status) && r.vendor && r.vendor_config)
					.map((r) => [bookingKey(r.vendor, JSON.parse(r.vendor_config)), r.course_id] as [string, string]),
			]),
		};
		let done = 0;
		{
			await mapLimit(picked, concurrency, async (row) => {
				try {
					const result = await discover(row, {
						findPlace: (r) => findPlace({ name: r.name, city: r.city, lat: Number(r.lat), lng: Number(r.lng) }, apiKey),
						browse: (website) => browseInFreshBrowser(website, { headless: flags.headful !== true }),
						complete: (d) => completeDetection(d),
					});
					applyDiscovery(row, result, claims);
				} catch (error) {
					update(row, { note: `discover failed: ${error instanceof Error ? error.message.slice(0, 120) : error}` });
				}
				console.log(`[${++done}/${picked.length}] ${row.course_id} ${row.name}: ${row.status} ${row.vendor && `(${row.vendor})`} - ${row.note}`);
				writeProgress(rows, file);
			});
		}
		console.log(count(picked));
		break;
	}

	case "add": {
		loadEnv();
		const picked = selectRows(rows, positional, ["found"]);
		const service =
			process.env.BROWSER_SERVICE_URL && process.env.BROWSER_SERVICE_API_KEY
				? { url: process.env.BROWSER_SERVICE_URL, apiKey: process.env.BROWSER_SERVICE_API_KEY }
				: process.env.EZLINKS_SERVICE_URL && process.env.EZLINKS_SERVICE_API_KEY
					? { url: process.env.EZLINKS_SERVICE_URL, apiKey: process.env.EZLINKS_SERVICE_API_KEY }
					: undefined;
		const scrape = liveScrape({ browserService: service });
		const { db, close } = createDb(undefined, { max: 2 });
		try {
			for (const row of picked) {
				const outcome = await addCourse(db, row, scrape);
				console.log(`${row.course_id} ${row.slug}: ${outcome.status} - ${outcome.note}`);
				writeProgress(rows, file);
			}
		} finally {
			await close();
		}
		console.log(count(picked));
		break;
	}

	case "activate": {
		loadEnv();
		const picked = selectRows(rows, positional, []);
		const slugs = picked.map((r) => r.slug);
		const { db, close } = createDb(undefined, { max: 2 });
		try {
			await activateCourses(db, slugs, { expensive: flags.expensive === true });
		} finally {
			await close();
		}
		for (const row of picked) update(row, { status: "live" });
		writeProgress(rows, file);
		console.log(`Active: ${slugs.join(", ")}. The site shows them within 5 minutes; tee times once the worker has scraped.`);
		break;
	}

	case "summary": {
		console.log(`${rows.length} courses`, count(rows));
		if (flags.metro) {
			const metros = [...new Set(rows.map((r) => r.metro))].sort();
			for (const metro of metros) console.log(metro || "(none)", count(rows.filter((r) => r.metro === metro)));
		}
		break;
	}

	default:
		throw new Error(`Unknown command ${command}. Commands: import, probe, add, activate, summary`);
}
