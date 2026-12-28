import { describe, expect, it } from "vite-plus/test";
import { type Span, textLines } from "./textLines";

const LINE_PX = 20;

/** The lines read off `text` as it is drawn: `|` is where it wraps, and each
 * `^` before a word sets that word one pixel lower. */
function linesOf(drawn: string): string[] {
	const text = drawn.replaceAll(/[|^]/gu, "");
	const rows = drawn.split("|").flatMap((line, row) =>
		[...line.matchAll(/(\^*)([^^\s]+)/gu)].map(([, drop, word]) => ({
			word,
			top: row * LINE_PX + drop.length,
		})),
	);
	function rowOf({ start }: Span) {
		const before = text.slice(0, start).match(/\S+/gu) ?? [];
		return { top: rows[before.length].top, height: LINE_PX };
	}
	return textLines(text, rowOf).map(({ start, end }) => text.slice(start, end));
}

describe("textLines", () => {
	it("is the whole text, without the spaces round it, when nothing wraps", () => {
		expect(linesOf("  Not measured by us yet.  ")).toEqual([
			"Not measured by us yet.",
		]);
	});

	it("starts a line at each word that wrapped", () => {
		expect(linesOf("Read off our |gauge by hand, |not yet")).toEqual([
			"Read off our",
			"gauge by hand,",
			"not yet",
		]);
	});

	it("keeps a word drawn a little lower on its line", () => {
		expect(linesOf("up to ^^2x |faster")).toEqual(["up to 2x", "faster"]);
	});

	it("has no line for blank text", () => {
		expect(linesOf(" \n ")).toEqual([]);
	});
});
