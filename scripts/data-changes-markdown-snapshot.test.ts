import { describe, expect, it } from "vite-plus/test";
import {
	argon,
	astra,
	plan,
	point,
	snapshot,
} from "../src/domain/data-changes-test-fixtures.ts";
import { summarizeDataChanges } from "../src/domain/data-changes.ts";
import type { DataSnapshot } from "../src/domain/data-changes.ts";
import { planId } from "../src/domain/test-ids.ts";
import { renderDataChanges } from "./data-changes-markdown.ts";

const large = { tier: "Large", color: "#111" } as const;

/** One edit of each detail kind: identity fields, frontier and plans. */
function edited(base: DataSnapshot): DataSnapshot {
	const renamed = point(astra, {
		name: "Astra Prime",
		lab: "other",
		labName: "Other",
		effortLabel: "Max",
		deprecated: true,
	});
	const max = { ...plan(1000), id: planId("claude-max-200"), label: "Max" };
	const frontier = {
		[astra]: { ...large, color: "#222" },
		[argon]: large,
	};
	return {
		...base,
		benchmarks: { ...base.benchmarks, models: [renamed, point(argon)] },
		chart: { ...base.chart, frontier },
		plans: [max],
	};
}

describe("detail lines of two snapshots", () => {
	it("renders every identity, frontier and plan edit", () => {
		const base = snapshot();
		const before = {
			...base,
			chart: { ...base.chart, frontier: { [astra]: large } },
		};
		const changes = summarizeDataChanges(before, edited(before));
		const lines = renderDataChanges(changes, []).split("\n");
		for (const line of [
			"- Astra Prime (`gpt-6-astra`, Max): name GPT-6 Astra → Astra Prime; lab lab → other; labName Lab → Other; effortLabel High → Max; deprecated false → true",
			"- Astra Prime (`gpt-6-astra`): Large, #111 → Large, #222",
			"- Gemini 4 Argon (`gemini-4-argon`): not on the frontier → Large, #111",
			"- Max (`claude-max-200`): new plan",
			"- Pro (`chatgpt-pro-200`): plan removed",
		])
			expect(lines).toContain(line);
	});
});
