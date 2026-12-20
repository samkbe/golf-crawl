import { describe, expect, it } from "vitest";
import { parseCsv, writeCsv } from "./csv";

describe("csv", () => {
	it("round-trips quotes, commas, newlines and empty cells", () => {
		const rows = [
			{ a: 'say "hi"', b: "x,y", c: "" },
			{ a: "two\nlines", b: "", c: "plain" },
		];
		expect(parseCsv(writeCsv(["a", "b", "c"], rows))).toEqual(rows);
	});

	it("reads CRLF files with a BOM and short rows", () => {
		expect(parseCsv('﻿a,b\r\n1,2\r\n3\r\n')).toEqual([
			{ a: "1", b: "2" },
			{ a: "3", b: "" },
		]);
	});
});
