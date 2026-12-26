import { expect, it } from "vite-plus/test";
import { parseEntry } from "./numberEntry";

it("reads a positive number", () => {
	expect(parseEntry("0.04")).toEqual({ kind: "number", value: 0.04 });
	expect(parseEntry("1.")).toEqual({ kind: "number", value: 1 });
});

it("tells an empty field from one that isn't a number the page takes", () => {
	expect(parseEntry(" ")).toEqual({ kind: "blank" });
	for (const text of ["0", "-5", "1e-7", "1000000001", "Infinity", "lots"])
		expect(parseEntry(text)).toEqual({ kind: "invalid" });
	expect(parseEntry("1000000000")).toEqual({ kind: "number", value: 1e9 });
});

it("takes the browser's word that a field it reads as empty holds text", () => {
	expect(parseEntry("", true)).toEqual({ kind: "invalid" });
});
