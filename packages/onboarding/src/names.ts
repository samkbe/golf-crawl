/** Shortens a listed name the way the site shows courses: "Avery Ranch Golf Club" → "Avery Ranch". */
export function displayName(name: string): string {
	let short = name.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
	const at = short.match(/^(?:The\s+)?Golf\s+(?:Club|Course|Links)\s+(?:at|of)\s+(?:the\s+)?(.+)$/i);
	if (at) short = at[1]!;
	const suffix =
		/\s+(?:(?:Golf\s+(?:&|and)\s+)?Country\s+Club|Golf\s+(?:&\s+\w+\s+)?(?:Club|Course|Links|Center|Complex|Resort|Park)|Golf)$/i;
	const stripped = short.replace(suffix, "").replace(/^The\s+/i, "").trim();
	return stripped.length >= 3 ? stripped : short;
}

/** camelCase slug, like the existing ones: "Star Ranch" → "starRanch". */
export function toSlug(text: string): string {
	const words = text
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/['’]/g, "")
		.replace(/&/g, " and ")
		.split(/[^A-Za-z0-9]+/)
		.filter(Boolean)
		.map((w) => w.toLowerCase());
	return words.map((w, i) => (i === 0 ? w : w[0]!.toUpperCase() + w.slice(1))).join("") || "course";
}

/** A slug not in `taken`: the name, then name + city, then numbered. Adds it to `taken`. */
export function uniqueSlug(name: string, city: string, taken: Set<string>): string {
	const base = toSlug(name);
	const options = [base, city ? base + toSlug(city).replace(/^./, (c) => c.toUpperCase()) : ""];
	let slug = options.find((s) => s && !taken.has(s));
	for (let n = 2; !slug; n++) if (!taken.has(`${base}${n}`)) slug = `${base}${n}`;
	taken.add(slug);
	return slug;
}

/** Texas is Central except the far west (El Paso and Hudspeth counties), which is Mountain. */
export function texasTimezone(county: string): string {
	return /^(el paso|hudspeth)$/i.test(county.trim()) ? "America/Denver" : "America/Chicago";
}
