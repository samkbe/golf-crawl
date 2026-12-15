type Level = "info" | "warn" | "error";

/** One JSON object per line, so Fly/Railway log search and any log drain can filter on fields. */
export function log(level: Level, event: string, fields: Record<string, unknown> = {}) {
	const line = JSON.stringify({ time: new Date().toISOString(), level, event, ...fields });
	(level === "error" ? console.error : console.log)(line);
}
