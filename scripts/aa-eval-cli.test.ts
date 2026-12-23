import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { parseArgs, summaryLine } from "./aa-eval-cli.ts";
import { InvalidCommandArguments } from "./effects/arguments.ts";

function parse(args: string[]) {
	return Effect.runSync(parseArgs(args));
}

describe("import-aa-evals arguments", () => {
	it("reads cached model and eval pages in any order", () => {
		expect(
			parse([
				"--eval-html",
				"frontierphysics=e1.html",
				"--html",
				"m1",
				"--html",
				"m2",
			]),
		).toEqual({
			html: ["m1", "m2"],
			evalHtml: new Map([["frontierphysics", "e1.html"]]),
		});
	});
	it("rejects a repeated cached eval even with different paths", () => {
		expect(() =>
			parse([
				"--eval-html",
				"omniscience=first.html",
				"--eval-html",
				"omniscience=second.html",
			]),
		).toThrow(
			new InvalidCommandArguments({
				message: "Repeated --eval-html for omniscience",
			}),
		);
	});
	it("defaults to live pages", () => {
		expect(parse([])).toEqual({ html: [], evalHtml: new Map() });
	});
});

describe("import-aa-evals argument errors", () => {
	it.each(["e1.html", "critpt-v2=e1.html", "=e1.html", "omniscience="])(
		"rejects an eval page %s that names no known eval and path",
		(value) => {
			expect(() => parse(["--eval-html", value])).toThrow(
				"--eval-html takes <eval>=<page.html>",
			);
		},
	);
	it.each(["--html", "--eval-html"])(
		"names %s when its path is missing",
		(flag) => {
			expect(() => parse([flag])).toThrow(`${flag} needs a file path`);
		},
	);
	it("rejects another option as a path", () => {
		expect(() => parse(["--html", "--eval-html", "omniscience=e1"])).toThrow(
			"--html needs a file path",
		);
		expect(() => parse(["--eval-html", "--html", "m1"])).toThrow(
			"--eval-html needs a file path",
		);
	});
	it("rejects an unknown flag", () => {
		expect(() => parse(["--wat"])).toThrow("Unknown argument --wat");
	});
});

function row(family: string, effort: string) {
	return { family, effort };
}

describe("import-aa-evals summary", () => {
	it("counts the distinct family and effort variants", () => {
		const rows = [
			row("a", "high"),
			row("a", "high"),
			row("a", "low"),
			row("b", "high"),
		];
		expect(summaryLine(rows)).toBe("Read 4 eval rows for 3 model variants");
	});
});
