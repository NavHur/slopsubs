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
import { planId } from "./test-ids";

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

describe("summarizeDataChanges one-sided figures", () => {
	const low = point(astra, {
		id: "gpt-6-astra-low",
		effort: "low",
		effortLabel: "Low",
		costPerTaskUsd: 5000,
	});

	it("lists a new scored point's figures after every move", () => {
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ shipped: [point(astra, { costPerTaskUsd: 10 }), low] }),
		);
		const intelligence = changes.taskFigures.filter(
			(c) => c.benchmark === "intelligence",
		);
		expect(intelligence.map((c) => c.effortLabel)).toEqual(["High", "Low"]);
		expect(changes.taskFigures.at(-1)?.effortLabel).toBe("Low");
	});

	it("leaves a dropped family's figures to the catalog section", () => {
		const changes = summarizeDataChanges(
			snapshot({ shipped: [point(astra), point(argon, { score: null })] }),
			snapshot({ catalog: [point(astra)] }),
		);
		expect(changes.taskFigures).toEqual([]);
	});
});

describe("summarizeDataChanges negative figures", () => {
	it.each([
		[-100, -200],
		[-10, 10],
	])("lists tokens moving from %d to %d", (was, now) => {
		const changes = summarizeDataChanges(
			snapshot({ shipped: [point(astra, { tokensPerTask: was })] }),
			snapshot({ shipped: [point(astra, { tokensPerTask: now })] }),
		);
		expect(changes.taskFigures[0]?.figures).toEqual([
			{ figure: "tokens", before: was, after: now },
		]);
	});
});

describe("summarizeDataChanges frontier entries", () => {
	it("lists an added family and a colour-only change", () => {
		const large = { tier: "Large", color: "#111" } as const;
		const recoloured = { ...large, color: "#222" };
		const changes = summarizeDataChanges(
			withFrontier({ [astra]: large }),
			withFrontier({ [astra]: recoloured, [argon]: large }),
		);
		expect(changes.frontier.map((c) => [c.before, c.after])).toEqual([
			[large, recoloured],
			[null, large],
		]);
	});
});

describe("summarizeDataChanges identity fields", () => {
	it.each([
		["lab", "other"],
		["labName", "Other"],
		["effortLabel", "Max"],
		["effortOrder", 10],
	] as const)("lists a changed %s", (field, value) => {
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({
				catalog: [point(astra, { [field]: value }), point(argon)],
			}),
		);
		expect(changes.identities.flatMap((c) => c.moves)).toMatchObject([
			{ field, after: String(value) },
		]);
	});

	it("lists a rename made only on the chart, once", () => {
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ shipped: [point(astra, { name: "Totally Different" })] }),
		);
		expect(changes.identities).toEqual([
			expect.objectContaining({ family: astra, efforts: ["High"] }),
		]);
	});
});

describe("summarizeDataChanges plan presence", () => {
	it("lists an added and a removed plan", () => {
		const base = snapshot();
		const added = { ...plan(1000), id: planId("claude-max-200"), label: "Max" };
		const changes = summarizeDataChanges(base, { ...base, plans: [added] });
		expect(changes.planFields).toEqual([
			{ planId: added.id, label: "Max", kind: "added" },
			{ planId: "chatgpt-pro-200", label: "Pro", kind: "removed" },
		]);
	});

	it("ignores a change of key order alone", () => {
		const base = snapshot();
		const cap = plan(1000).reportedCap;
		if (!cap) throw new Error("expected a reported cap");
		const { basis, ...rest } = cap;
		const reordered = { ...plan(1000), reportedCap: { basis, ...rest } };
		const changes = summarizeDataChanges(base, {
			...base,
			plans: [reordered],
		});
		expect(changes.planFields).toEqual([]);
	});
});
