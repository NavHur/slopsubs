import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import {
	readModels as readModelsEffect,
	resolveRows as resolveRowsEffect,
} from "./aa-evals";
import { AaImportError } from "./aa-import-error";
import { readAaModelPages } from "./aa-model-pages";
import { pageOf, scoredRecord, type Fixture } from "./aa-test-pages";
import { flightFromHtml as flightFromHtmlEffect } from "./flight";
import type { BenchmarkPoint } from "./model";

const flightFromHtml = (...args: Parameters<typeof flightFromHtmlEffect>) =>
	Effect.runSync(flightFromHtmlEffect(...args));
const readModels = (...args: Parameters<typeof readModelsEffect>) =>
	Effect.runSync(readModelsEffect(...args));
const resolveRows = (...args: Parameters<typeof resolveRowsEffect>) =>
	Effect.runSync(resolveRowsEffect(...args));

const rowsOf = (...pages: Fixture[][]) =>
	readModels(
		Effect.runSync(
			readAaModelPages(
				pages.map((records) => pageOf(records.map(scoredRecord))),
				[],
			),
		),
	).flatMap((model) => model.rows);

describe("readModels", () => {
	it("files an effortless reasoning model under default, not the previous model's effort", () => {
		const rows = rowsOf([
			{ release: "alpha", effort: "high", score: 0.5 },
			{ release: "beta", score: 0.4 },
		]);
		expect(rows.map((r) => [r.family, r.effort])).toEqual([
			["alpha", "high"],
			["beta", "default"],
		]);
	});

	it("reads an effortless model that does not reason as effort none", () => {
		const [row] = rowsOf([{ release: "beta", reasons: false, score: 0.4 }]);
		expect(row.effort).toBe("none");
	});

	it("reads each scored eval, leaving figures null for a record without index figures", () => {
		expect(rowsOf([{ release: "alpha", effort: "low", score: 0.5 }])).toEqual([
			{
				family: "alpha",
				effort: "low",
				eval: "omniscience",
				score: 0.5,
				costPerTaskUsd: null,
				tokensPerTask: null,
				secondsPerTask: null,
			},
		]);
	});

	it("reads a model two pages embed once", () => {
		const alpha = { release: "alpha", score: 0.5 };
		expect(rowsOf([alpha], [alpha])).toHaveLength(1);
	});

	it("stops when two pages score one model differently", () => {
		expect(() =>
			rowsOf(
				[{ release: "alpha", score: 0.5 }],
				[{ release: "alpha", score: 0.6 }],
			),
		).toThrow(/disagree on alpha/);
	});
});

function catalogModel(family: string, effort: string): BenchmarkPoint {
	return { family, effort } as BenchmarkPoint;
}

const row = (family: string, effort: string) => ({
	family,
	effort,
	eval: "omniscience" as const,
	score: 0.5,
	costPerTaskUsd: null,
	tokensPerTask: null,
	secondsPerTask: null,
});

describe("resolveRows", () => {
	const byFamily = new Map([["beta", [catalogModel("beta", "default")]]]);

	it("files the effortless model under its catalog effort end to end", () => {
		const raw = rowsOf([
			{ release: "alpha", effort: "high", score: 0.5 },
			{ release: "beta", score: 0.4 },
		]);
		const { rows, skips } = resolveRows(raw, byFamily);
		expect(rows.map((r) => [r.family, r.effort])).toEqual([
			["beta", "default"],
		]);
		expect([...skips.families]).toEqual(["alpha"]);
	});

	it("files the website's one named effort under a sole default, logged", () => {
		const { rows, skips } = resolveRows([row("beta", "xhigh")], byFamily);
		expect(rows.map((r) => r.effort)).toEqual(["default"]);
		expect([...skips.mappedToDefault]).toEqual(["beta (xhigh)"]);
	});

	it("skips a sole default family the website lists at two efforts", () => {
		const raw = [row("beta", "medium"), row("beta", "high")];
		const { rows, skips } = resolveRows(raw, byFamily);
		expect(rows).toEqual([]);
		expect([...skips.efforts]).toEqual(["beta (medium)", "beta (high)"]);
	});

	it("files effortless reasoning and non-reasoning models by their mode", () => {
		const raw = rowsOf([
			{ release: "gamma", reasons: true, score: 0.5 },
			{
				release: "gamma",
				slug: "gamma-non-reasoning",
				reasons: false,
				score: 0.3,
			},
		]);
		const gamma = [
			catalogModel("gamma", "default"),
			catalogModel("gamma", "none"),
		];
		const { rows } = resolveRows(raw, new Map([["gamma", gamma]]));
		expect(rows.map((r) => [r.effort, r.score])).toEqual([
			["default", 0.5],
			["none", 0.3],
		]);
	});

	it("logs a reasoning model skipped for a sole none family", () => {
		const onlyNone = new Map([["beta", [catalogModel("beta", "none")]]]);
		const { rows, skips } = resolveRows([row("beta", "default")], onlyNone);
		expect(rows).toEqual([]);
		expect([...skips.efforts]).toEqual(["beta (default)"]);
	});

	it("skips a named effort a multi-variant family lacks", () => {
		const models = [catalogModel("beta", "low"), catalogModel("beta", "high")];
		const { rows, skips } = resolveRows(
			[row("beta", "max"), row("beta", "low")],
			new Map([["beta", models]]),
		);
		expect(rows.map((r) => r.effort)).toEqual(["low"]);
		expect([...skips.efforts]).toEqual(["beta (max)"]);
	});

	it("throws on two rows for one family, effort and eval", () => {
		expect(() =>
			resolveRows([row("beta", "default"), row("beta", "default")], byFamily),
		).toThrow(/Two rows for beta@default@omniscience/);
	});
});

it("concatenates flight chunks in page order", () => {
	expect(
		flightFromHtml(
			'<script>self.__next_f.push([1,"first\\n"])</script><script>self.__next_f.push([1,"second"])</script>',
		),
	).toBe("first\nsecond");
});

it("rejects a flight chunk with no string literal", () => {
	expect(() => flightFromHtml("__next_f.push([1,42])")).toThrow(
		/has no string literal/,
	);
});

it("rejects a malformed flight chunk as an AA import error", () => {
	expect(() => flightFromHtml(String.raw`__next_f.push([1,"\q"])`)).toThrow(
		AaImportError,
	);
});

it("reports malformed HTML in the typed failure channel", () => {
	expect(Effect.runSync(Effect.flip(flightFromHtmlEffect("")))).toBeInstanceOf(
		AaImportError,
	);
});
