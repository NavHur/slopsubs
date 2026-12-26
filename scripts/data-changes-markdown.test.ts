import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import type { DataChanges, ScoreChange } from "../src/domain/data-changes.ts";
import { FamilyIdSchema } from "../src/domain/model.ts";
import { printedScore } from "../src/domain/rounding.ts";
import {
	astra,
	none,
	point,
	scoreChange,
	valueChange,
	VALUE_NUMBERS,
	INPUT_PRICES,
	OUTPUT_PRICES,
	movesOf,
} from "./data-changes-markdown-fixtures.ts";
import { renderDataChanges } from "./data-changes-markdown.ts";

describe("renderDataChanges", () => {
	it("shows every kind of change", () => {
		const body = renderDataChanges(
			{
				...none,
				familiesAdded: [
					{
						family: Schema.decodeSync(FamilyIdSchema)("muse-spark-1-4"),
						name: "Muse Spark 1.4",
					},
				],
				familiesRemoved: [
					{
						family: Schema.decodeSync(FamilyIdSchema)("old-model"),
						name: "Old Model",
					},
				],
				scores: [scoreChange],
				prices: [
					{
						family: astra,
						name: "GPT-6 Astra",
						effortLabel: null,
						before: { input: 2, output: 10 },
						after: { input: 1.5, output: 10 },
					},
				],
				planValues: [valueChange],
				changedFiles: ["benchmarks.json", "plans.json"],
				refetchedFiles: ["frontiercode.json"],
			},
			[],
		);
		for (const text of [
			"Muse Spark 1.4",
			"Old Model",
			"70.0 → 72.5",
			"$2 / $10 → $1.5 / $10",
			"21× → 25×",
			"GPT-6 Astra (`gpt-6-astra`)",
			"`plans.json`",
			"`frontiercode.json`",
		])
			expect(body).toContain(text);
	});
});

describe("values that round the same", () => {
	it.each([
		[21, 21.4],
		[0.01, 0.01002],
	])("tells a plan value of %d and %d apart", (before, after) => {
		const body = renderDataChanges(
			{
				...none,
				planValues: [{ ...valueChange, before, after }],
			},
			[],
		);
		const [was, now] = movesOf(body, VALUE_NUMBERS);
		expect(was).not.toBe(now);
	});
});

describe("list prices that round the same", () => {
	it.each([
		["input", INPUT_PRICES, 0.141, 0.144],
		["input", INPUT_PRICES, 2, 2.004],
		["input", INPUT_PRICES, 1.23456781, 1.23456782],
		["output", OUTPUT_PRICES, 100.1, 100.4],
	])(
		"tells a list price %s that rounds the same apart",
		(side, pattern, was, now) => {
			const body = renderDataChanges(
				{
					...none,
					prices: [
						{
							family: astra,
							name: "GPT-6 Astra",
							effortLabel: null,
							before: { input: 5, output: 5, [side]: was },
							after: { input: 5, output: 5, [side]: now },
						},
					],
				},
				[],
			);
			const [before, after] = movesOf(body, pattern);
			expect(before).not.toBe(after);
		},
	);
});

describe("a score move", () => {
	it.each([
		[
			{
				...point,
				benchmark: "aa-briefcase",
				kind: "moved",
				before: printedScore(1797),
				after: printedScore(1796.9),
			},
			"- AA Briefcase: GPT-6 Astra (High) 1797.0 → 1796.9 (−0.1)",
		],
		[
			{
				...point,
				benchmark: "frontiercode",
				kind: "moved",
				before: printedScore(31.6),
				after: printedScore(31.8),
			},
			"- Cognition FrontierCode 2.0: GPT-6 Astra (High) 31.6% → 31.8% (+0.2)",
		],
	] satisfies [ScoreChange, string][])(
		"prints a score move as the gap between its printed scores",
		(change, line) => {
			const body = renderDataChanges({ ...none, scores: [change] }, []);
			expect(body.split("\n")).toContain(line);
		},
	);
});

describe("score points", () => {
	it("shows a score point that appeared or lost its score", () => {
		const body = renderDataChanges(
			{
				...none,
				scores: [
					{
						...point,
						effortLabel: "Low",
						kind: "new",
						after: printedScore(72.5),
					},
					{
						...point,
						effortLabel: "Max",
						kind: "unscored",
						before: printedScore(70),
					},
				],
			},
			[],
		);
		expect(body).toContain("(Low) new");
		expect(body).toContain("(Max) 70.0, no longer scored");
	});
});

describe("the closing line", () => {
	it("ends a refetch-only body with a line starting 'No data changed.'", () => {
		const body = renderDataChanges(
			{
				...none,
				refetchedFiles: ["benchmarks.json", "chart-benchmarks.json"],
			},
			[],
		);
		const lastLine = body.split("\n").at(-1) ?? "";
		expect(lastLine.startsWith("No data changed.")).toBe(true);
	});

	it("does not start the last line 'No data changed.' when files changed", () => {
		const body = renderDataChanges(
			{
				...none,
				scores: [scoreChange],
				changedFiles: ["chart-benchmarks.json"],
				refetchedFiles: ["benchmarks.json"],
			},
			[],
		);
		const lastLine = body.split("\n").at(-1) ?? "";
		expect(lastLine.startsWith("No data changed.")).toBe(false);
	});
});

describe("what the summary leaves out", () => {
	it("says so even when a score line is listed", () => {
		const body = renderDataChanges(
			{
				...none,
				scores: [scoreChange],
				changedFiles: ["chart-benchmarks.json"],
			},
			[],
		);
		expect(body).toContain("70.0 → 72.5");
		expect(body).toContain(
			"Not listed here: cost, token and time moves within 1.5×",
		);
	});

	it("says nothing about it when no data changed", () => {
		const body = renderDataChanges(none, []);
		expect(body).not.toContain("Not listed here");
	});
});

const details: DataChanges = {
	...none,
	taskFigures: [
		{
			...point,
			benchmark: "terminalbench-4-1",
			figures: [{ figure: "cost", before: 11.36, after: 18.47 }],
			ratio: 18.47 / 11.36,
		},
	],
	frontier: [
		{
			family: astra,
			name: "GPT-6 Astra",
			before: { tier: "Large", color: "#111" },
			after: null,
		},
	],
	identities: [
		{
			family: astra,
			name: "Claude Opus 5.6",
			efforts: ["High", "Low"],
			moves: [
				{
					field: "name",
					before: "GPT-6 Astra",
					after: "Claude Opus 5.6",
				},
			],
		},
	],
	planFields: [
		{
			planId: valueChange.planId,
			label: "Pro",
			kind: "changed",
			fields: ["sourceUrl"],
		},
	],
	prices: [
		{
			family: astra,
			name: "GPT-6 Astra",
			effortLabel: "Low",
			before: { input: 2, output: 10 },
			after: { input: 20, output: 10 },
		},
	],
	changedFiles: ["chart-benchmarks.json", "plans.json"],
};

describe("detail lines", () => {
	it("names the model, plan or family behind each detail", () => {
		const body = renderDataChanges(details, []);
		const lines = body.split("\n");
		for (const line of [
			"- Terminal-Bench 4.1: GPT-6 Astra (High) cost $11.36 → $18.47",
			"- GPT-6 Astra (`gpt-6-astra`): Large, #111 → not on the frontier",
			"- Claude Opus 5.6 (`gpt-6-astra`, High, Low): name GPT-6 Astra → Claude Opus 5.6",
			"- Pro (`chatgpt-pro-200`): `sourceUrl`",
			"- GPT-6 Astra (Low): $2 / $10 → $20 / $10 per MTok (input / output)",
		])
			expect(lines).toContain(line);
	});
});
