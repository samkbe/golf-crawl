const SEARCH_URL = "https://txaustinweb.myvscloud.com/webtrac/web/search.html";
const NAV_TIMEOUT_MS = 30_000;
const PAGE_DELAY_MS = 2_000;
const PROXY_PORTS = [14001, 14002, 14003, 14004, 14005, 14006, 14007, 14008, 14009, 14010];
const UNUSED_ASSETS = ["png", "jpg", "jpeg", "gif", "webp", "svg", "ico", "woff", "woff2", "ttf"].map((e) => `*.${e}*`);

/** The site's "secondarycode" for each course. */
const COURSE_CODES = { "Jimmy Clay": "1", "Roy Kizer": "2", "Morris Williams": "3", Lions: "4" };

const BLOCKED_STATUSES = new Set([401, 403, 429, 503]);
const BLOCKED_TITLE = /just a moment|attention required|access denied/i;

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One row of the results table, as shown on the page. The worker's adapter interprets it. */
export interface GolfAtxRow {
	course: string;
	/** MM/DD/YYYY */
	date: string;
	/** e.g. "3:10 pm" */
	time: string;
	openSlots: string;
}

/** The site refused the request (Cloudflare). Not retried here: hammering it only makes that worse. */
class BlockedError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "BlockedError";
	}
}

/** The page loaded but doesn't look the way we expect. */
class SchemaChangedError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "SchemaChangedError";
	}
}

// One Golf ATX scrape (and one browser) at a time.
let lock: Promise<unknown> = Promise.resolve();

function runExclusive<T>(fn: () => Promise<T>): Promise<T> {
	const result = lock.then(fn, fn);
	lock = result.then(
		() => undefined,
		() => undefined
	);
	return result;
}

/** Navigates and checks that we got the real page, so a block is never mistaken for a layout change. */
async function open(page: any, url: string, step: string): Promise<void> {
	const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });
	const status: number = response?.status() ?? 0;
	const title: string = await page.title();
	if (BLOCKED_STATUSES.has(status) || BLOCKED_TITLE.test(title)) {
		const ray = response?.headers()["cf-ray"] ?? "none";
		throw new BlockedError(`Golf ATX blocked the ${step} (status ${status}, title "${title}", ray ${ray})`);
	}
	if (status >= 400) throw new Error(`Golf ATX ${step} returned ${status}`);
}

async function readCsrfToken(page: any): Promise<string> {
	const token: string | null = await page.evaluate(
		() => document.querySelector<HTMLInputElement>('input[name="_csrf_token"]')?.value ?? null
	);
	if (!token) throw new SchemaChangedError("Golf ATX page has no CSRF token");
	return token;
}

async function readRows(page: any): Promise<GolfAtxRow[]> {
	const rows: Record<string, string>[] = await page.$$eval(".result-content tbody tr", (trs: Element[]) =>
		trs.map((tr) =>
			Object.fromEntries(
				Array.from(tr.querySelectorAll("td")).map((td) => {
					// Each cell starts with a hidden <span class="mobile-column-header"> label.
					const header = td.querySelector(".mobile-column-header");
					const value = Array.from(td.childNodes)
						.filter((node) => node !== header)
						.map((node) => node.textContent ?? "")
						.join("");
					return [header?.textContent?.trim() ?? "", value.trim()];
				})
			)
		)
	);
	return rows.map((cells) => {
		const row = {
			course: cells["Course"] ?? "",
			date: cells["Date"] ?? "",
			time: cells["Time"] ?? "",
			openSlots: cells["Open Slots"] ?? "",
		};
		if (!row.course || !row.date || !row.time) {
			throw new SchemaChangedError(`Golf ATX row is missing a column; found: ${Object.keys(cells).join(", ")}`);
		}
		return row;
	});
}

/**
 * Searches one course at a time: a search over all courses stops at 100 tee times (a busy day
 * has over 200), while a single course comes back complete on one page.
 */
async function scrape(page: any, date: string): Promise<GolfAtxRow[]> {
	await open(page, `${SEARCH_URL}?display=detail&module=GR&secondarycode=1`, "search form");
	const csrfToken = await readCsrfToken(page);
	const [yyyy, mm, dd] = date.split("-");

	const rows: GolfAtxRow[] = [];
	for (const [name, code] of Object.entries(COURSE_CODES)) {
		await delay(PAGE_DELAY_MS);
		const query = new URLSearchParams({
			Action: "Start",
			secondarycode: code,
			begindate: `${mm}/${dd}/${yyyy}`,
			begintime: "05:00 am",
			numberofplayers: "1",
			numberofholes: "18",
			_csrf_token: csrfToken,
			module: "GR",
		});
		await open(page, `${SEARCH_URL}?${query}`, `${name} search`);
		await readCsrfToken(page); // Every real search page has one, so an empty result is a genuine one.

		// Storing part of a day would look like the rest is sold out, so fail instead of truncating.
		const incomplete: boolean = await page.evaluate(
			() =>
				/more than \d+ records/i.test(document.body.textContent ?? "") ||
				Array.from(document.querySelectorAll("[data-click-set-value]")).some(
					(el) => Number(el.getAttribute("data-click-set-value")) > 1
				)
		);
		if (incomplete) throw new SchemaChangedError(`Golf ATX returned only part of the results for ${name}`);
		rows.push(...(await readRows(page)));
	}
	return rows;
}

/** A random sticky-session port, so each scrape keeps one IP throughout and the next uses another. */
function getProxy() {
	const host = process.env.DECODO_PROXY_HOST?.trim();
	const username = process.env.DECODO_PROXY_USERNAME?.trim();
	const password = process.env.DECODO_PROXY_PASSWORD?.trim();
	if (!host || !username || !password) return undefined;
	const port = PROXY_PORTS[Math.floor(Math.random() * PROXY_PORTS.length)]!;
	return { host, port, username, password };
}

/**
 * Every 18-hole tee time on one date at the four City of Austin courses. Goes through the Decodo
 * proxy because the site blocks Railway's own IPs. One attempt only: after a block the worker
 * leaves the site alone for a while.
 */
export async function scrapeGolfAtx(date: string): Promise<GolfAtxRow[]> {
	return runExclusive(async () => {
		const started = Date.now();
		const proxy = getProxy();
		if (!proxy) console.warn("DECODO_PROXY_* env vars not fully set; scraping Golf ATX without a proxy");

		const { connect } = await import("puppeteer-real-browser");
		const { browser, page } = await connect({
			headless: false,
			args: ["--no-sandbox", "--disable-setuid-sandbox"],
			turnstile: false,
			connectOption: {},
			...(proxy ? { proxy } : {}),
		});

		let bytes = 0;
		let outcome = "failed";
		try {
			// Proxy traffic is billed by size: count it, and skip what we never look at.
			const cdp = await (page as any).createCDPSession();
			await cdp.send("Network.enable");
			await cdp.send("Network.setBlockedURLs", { urls: UNUSED_ASSETS });
			cdp.on("Network.loadingFinished", (e: { encodedDataLength: number }) => (bytes += e.encodedDataLength));

			const rows = await scrape(page, date);
			outcome = `${rows.length} rows`;
			return rows;
		} finally {
			const kb = Math.round(bytes / 1024);
			console.log(`Golf ATX ${date} via ${proxy?.port ?? "direct"}: ${outcome}, ${kb} KB, ${Date.now() - started}ms`);
			await browser.close().catch(() => {});
		}
	});
}
