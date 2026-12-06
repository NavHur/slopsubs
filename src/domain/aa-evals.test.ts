import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import {
	pickModel as pickModelEffect,
	readModels as readModelsEffect,
	resolveRows as resolveRowsEffect,
} from "./aa-evals";
import { AaImportError } from "./aa-import-error";
import { pageOf, scoredRecord, type Fixture } from "./aa-test-pages";
import { flightFromHtml as flightFromHtmlEffect } from "./flight";
import type { BenchmarkPoint } from "./model";

const flightFromHtml = (...args: Parameters<typeof flightFromHtmlEffect>) =>
	Effect.runSync(flightFromHtmlEffect(...args));
const pickModel = (...args: Parameters<typeof pickModelEffect>) =>
	Effect.runSync(pickModelEffect(...args));
const readModels = (...args: Parameters<typeof readModelsEffect>) =>
	Effect.runSync(readModelsEffect(...args));
const resolveRows = (...args: Parameters<typeof resolveRowsEffect>) =>
	Effect.runSync(resolveRowsEffect(...args));

const rowsOf = (...pages: Fixture[][]) =>
	readModels(
		pages.map((records) => flightFromHtml(pageOf(records.map(scoredRecord)))),
	).flatMap((model) => model.rows);

describe("readModels", () => {
	it("keeps an effortless model's effort null instead of the previous model's", () => {
		const rows = rowsOf([
			{ release: "alpha", effort: "high", score: 0.5 },
			{ release: "beta", score: 0.4 },
		]);
		expect(rows.map((r) => [r.family, r.effort])).toEqual([
			["alpha", "high"],
			["beta", null],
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

const row = (family: string, effort: string | null) => ({
	family,
	effort,
	eval: "omniscience" as const,
	score: 0.5,
	costPerTaskUsd: null,
	tokensPerTask: null,
	secondsPerTask: null,
});

describe("pickModel", () => {
	it("files an effortless row under the family's only model", () => {
		const only = catalogModel("beta", "default");
		expect(pickModel([only], null, "beta")).toBe(only);
	});

	it("skips a named effort a multi-variant family lacks", () => {
		const models = [catalogModel("beta", "low"), catalogModel("beta", "high")];
		expect(pickModel(models, "max", "beta")).toBeNull();
	});

	it("skips a reasoning model whose family has only a non-reasoning model", () => {
		expect(pickModel([catalogModel("beta", "none")], null, "beta")).toBeNull();
	});

	it("throws for a null effort against a none and one reasoning variant", () => {
		const models = [catalogModel("beta", "none"), catalogModel("beta", "high")];
		expect(() => pickModel(models, null, "beta")).toThrow(
			/Ambiguous null effort for beta/,
		);
	});

	it("throws when a null effort fits several models and no fallback", () => {
		const models = [catalogModel("beta", "low"), catalogModel("beta", "high")];
		expect(() => pickModel(models, null, "beta")).toThrow(
			/Ambiguous null effort for beta/,
		);
	});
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

	it("logs an effortless reasoning model skipped for a sole none family", () => {
		const onlyNone = new Map([["beta", [catalogModel("beta", "none")]]]);
		const { rows, skips } = resolveRows([row("beta", null)], onlyNone);
		expect(rows).toEqual([]);
		expect([...skips.efforts]).toEqual(["beta (reasoning)"]);
	});

	it("throws on two rows for one family, effort and eval", () => {
		expect(() =>
			resolveRows([row("beta", null), row("beta", "default")], byFamily),
		).toThrow(/Two rows for beta@default@omniscience/);
	});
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
