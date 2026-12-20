/** Minimal RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */

export function parseCsv(text: string): Record<string, string>[] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = "";
	let quoted = false;
	const input = text.replace(/^﻿/, "");

	for (let i = 0; i < input.length; i++) {
		const ch = input[i]!;
		if (quoted) {
			if (ch === '"' && input[i + 1] === '"') {
				field += '"';
				i++;
			} else if (ch === '"') quoted = false;
			else field += ch;
		} else if (ch === '"') quoted = true;
		else if (ch === ",") {
			row.push(field);
			field = "";
		} else if (ch === "\n" || ch === "\r") {
			if (ch === "\r" && input[i + 1] === "\n") i++;
			row.push(field);
			rows.push(row);
			row = [];
			field = "";
		} else field += ch;
	}
	if (field !== "" || row.length > 0) {
		row.push(field);
		rows.push(row);
	}

	const [header, ...body] = rows.filter((r) => r.some((cell) => cell !== ""));
	if (!header) return [];
	return body.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ""])));
}

const quote = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

export function writeCsv(columns: readonly string[], rows: Record<string, string>[]): string {
	const lines = [columns.map(quote).join(",")];
	for (const row of rows) lines.push(columns.map((c) => quote(row[c] ?? "")).join(","));
	return lines.join("\n") + "\n";
}
