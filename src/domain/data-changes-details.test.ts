import { describe, expect, it } from "vite-plus/test";
import { summarizeDataChanges } from "./data-changes";
import type { DataSnapshot } from "./data-changes";
import {
	argon,
	astra,
	plan,
	point,
	snapshot,
} from "./data-changes-test-fixtures";

function withFrontier(
	frontier: DataSnapshot["chart"]["frontier"],
	base = snapshot(),
): DataSnapshot {
	return { ...base, chart: { ...base.chart, frontier } };
}

describe("summarizeDataChanges task figures", () => {
	it("lists a cost that moved past the ratio, with its point", () => {
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ shipped: [point(astra, { costPerTaskUsd: 10 })] }),
		);
		expect(changes.taskFigures).toContainEqual(
			expect.objectContaining({
				benchmark: "intelligence",
				family: astra,
				effortLabel: "High",
				figures: [{ figure: "cost", before: 1, after: 10 }],
			}),
		);
	});

	it("leaves out a time that moved within the ratio", () => {
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ shipped: [point(astra, { secondsPerTask: 14 })] }),
		);
		expect(changes.taskFigures).toEqual([]);
	});
});

describe("summarizeDataChanges task figure points", () => {
	it("lists a new unscored point that has a cost", () => {
		const costOnly = point(astra, {
			id: "gpt-6-astra-low",
			effort: "low",
			effortLabel: "Low",
			score: null,
		});
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ shipped: [point(astra), costOnly] }),
		);
		expect(changes.taskFigures.map((c) => c.effortLabel)).toContain("Low");
	});

	it("puts the largest move first", () => {
		const changes = summarizeDataChanges(
			snapshot({ shipped: [point(astra), point(argon)] }),
			snapshot({
				shipped: [
					point(astra, { tokensPerTask: 2000 }),
					point(argon, { tokensPerTask: 50_000 }),
				],
			}),
		);
		expect(changes.taskFigures[0]?.family).toBe(argon);
	});
});

describe("summarizeDataChanges frontier", () => {
	it("lists a family dropped from the frontier and a tier change", () => {
		const large = { tier: "Large", color: "#111" } as const;
		const changes = summarizeDataChanges(
			withFrontier({ [astra]: large, [argon]: large }),
			withFrontier({ [argon]: { ...large, tier: "Medium" } }),
		);
		expect(changes.frontier).toEqual([
			{ family: astra, name: "GPT-6 Astra", before: large, after: null },
			{
				family: argon,
				name: "Gemini 4 Argon",
				before: large,
				after: { tier: "Medium", color: "#111" },
			},
		]);
	});
});

describe("summarizeDataChanges identities", () => {
	it("lists a renamed, deprecated model once for its efforts", () => {
		const low = {
			id: "gpt-6-astra-low",
			effort: "low",
			effortLabel: "Low",
		} as const;
		const renamed = { name: "Claude Opus 5.6", deprecated: true };
		const changes = summarizeDataChanges(
			snapshot({ catalog: [point(astra), point(astra, low)] }),
			snapshot({
				catalog: [point(astra, renamed), point(astra, { ...low, ...renamed })],
			}),
		);
		expect(changes.identities).toEqual([
			{
				family: astra,
				name: "Claude Opus 5.6",
				efforts: ["High", "Low"],
				moves: [
					{ field: "name", before: "GPT-6 Astra", after: "Claude Opus 5.6" },
					{ field: "deprecated", before: "false", after: "true" },
				],
			},
		]);
	});
});

describe("summarizeDataChanges plan fields", () => {
	it("names the plan fields an edit changed", () => {
		const before = snapshot();
		const edited = {
			...plan(1000),
			sourceUrl: "https://evil.example/claude",
			limits: "unlimited",
		};
		const changes = summarizeDataChanges(before, {
			...before,
			plans: [edited],
		});
		expect(changes.planFields).toEqual([
			{
				planId: "chatgpt-pro-200",
				label: "Pro",
				kind: "changed",
				fields: ["limits", "sourceUrl"],
			},
		]);
	});
});
