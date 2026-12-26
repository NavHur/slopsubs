import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import {
	readModels as readModelsEffect,
	resolveRows as resolveRowsEffect,
} from "./aa-evals";
import { readAaModelPages } from "./aa-model-pages";
import { pageOf, scoredRecord, type Fixture } from "./aa-test-pages";
import type { BenchmarkPoint, Effort } from "./model";
import { familyId } from "./test-ids";
import { benchmarkPoint } from "./test-points";

function readModels(...args: Parameters<typeof readModelsEffect>) {
	return Effect.runSync(readModelsEffect(...args));
}
function resolveRows(...args: Parameters<typeof resolveRowsEffect>) {
	return Effect.runSync(resolveRowsEffect(...args));
}

function rowsOf(...pages: Fixture[][]) {
	return readModels(
		Effect.runSync(
			readAaModelPages(
				pages.map((records) => pageOf(records.map(scoredRecord))),
				[],
			),
		),
	).flatMap((model) => model.rows);
}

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
		const [only] = rowsOf([{ release: "beta", reasons: false, score: 0.4 }]);
		expect(only.effort).toBe("none");
	});

	it("reads each scored eval, leaving figures null for a record without index figures", () => {
		expect(rowsOf([{ release: "alpha", effort: "low", score: 0.5 }])).toEqual([
			{
				family: "alpha",
				effort: "low",
				eval: "omniscience",
				release: { name: "alpha-low", released: "2026-10-23" },
				score: 0.5,
				costPerTaskUsd: null,
				tokensPerTask: null,
				outputSpeed: null,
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

function catalogModel(family: string, effort: Effort): BenchmarkPoint {
	return benchmarkPoint({ family: familyId(family), effort });
}

function row(family: string, effort: string) {
	return {
		family,
		effort,
		eval: "omniscience" as const,
		release: { name: family, released: "2026-10-23" },
		score: 0.5,
		costPerTaskUsd: null,
		tokensPerTask: null,
		outputSpeed: null,
	};
}

const byFamily = new Map([["beta", [catalogModel("beta", "default")]]]);

describe("resolveRows", () => {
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
});

describe("resolveRows modes and variants", () => {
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
