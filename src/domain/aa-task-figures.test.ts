import { describe, expect, it } from "vite-plus/test";
import { rowKey } from "./aa-evals";
import {
	type PriorRow,
	catalogOf,
	run,
	figuresOf,
	rowOf,
	withPage,
} from "./aa-task-figures-test-fixtures";
import {
	ALPHA,
	SONNET,
	evalPageOf,
	evalPageRecord,
	evalPagesOf,
	modelRecord,
} from "./aa-test-pages";
import { AA_EVAL_IDS } from "./enums";
import { familyId } from "./test-ids";
import { benchmarkPoint } from "./test-points";

// AA's record with one eval's weighted cost gone and the total still adding up.
function recordWithDroppedCost(index: number) {
	const record = modelRecord();
	const costs = record.intelligenceIndexCostPerTask;
	const [dropped] = costs.evaluations.splice(index, 1);
	costs.cost.total -= dropped.weightedCostPerTask;
	return { record, droppedSlug: dropped.slug };
}

describe("importAaEvals placement", () => {
	it("files a family's one reasoning record that names no effort under the catalog's row", () => {
		const unnamed = { ...modelRecord(), effort: null };
		const { rows } = run({ models: [unnamed] });
		expect(rows.length).toBeGreaterThan(0);
		expect(new Set(rows.map((r) => r.effort))).toEqual(new Set(["max"]));
	});
});

describe("importAaEvals row order", () => {
	it("orders rows by family, effort and eval, whatever order AA lists models in", () => {
		const max = modelRecord();
		const low = {
			...max,
			id: "b171d979-0000-0000-0000-000000000000",
			slug: `${SONNET.slug}-low`,
			effort: { slug: "low" },
		};
		const alpha = modelRecord({ who: ALPHA });
		const byFamily = catalogOf(ALPHA.slug, SONNET.slug);
		byFamily.set(
			SONNET.slug,
			(["max", "low"] as const).map((effort) =>
				benchmarkPoint({ family: familyId(SONNET.slug), effort }),
			),
		);
		const expected = [
			"alpha@max",
			`${SONNET.slug}@low`,
			`${SONNET.slug}@max`,
		].flatMap((place) => AA_EVAL_IDS.map((evalId) => `${place}@${evalId}`));
		for (const models of [
			[max, low, alpha],
			[alpha, max, low],
			[low, alpha, max],
		]) {
			const { rows } = run({ models, byFamily });
			expect(rows.map(rowKey)).toEqual(expected);
		}
	});
});

describe("importAaEvals cost", () => {
	it("reads each eval's cost per task as AA's weighted cost over the eval's weight", () => {
		expect(figuresOf(run().rows)).toEqual({
			"aa-briefcase": 20.47391,
			"automationbench-aa": 1.03244,
			"terminalbench-4-1": 12.64644,
			"frontiercode-2-0": 11.55752,
			omniscience: 0.15182,
			"gdp-pdf": 0.79433,
			"hle-diamond": 0.80372,
			frontierphysics: 1.92674,
			"terminal-bench-science": 23.76071,
		});
	});
});

describe("importAaEvals tokens and time", () => {
	it("reads tokens per task from the eval page's counts over the eval's task count", () => {
		const { rows } = run();
		expect(rowOf(rows, "aa-briefcase")?.tokensPerTask).toBe(625176);
		expect(rowOf(rows, "omniscience")?.tokensPerTask).toBe(15148);
	});

	it("reads time per task as tokens over the model's output speed", () => {
		const { rows } = run();
		expect(rowOf(rows, "aa-briefcase")?.secondsPerTask).toBe(4371);
		expect(rowOf(rows, "omniscience")?.secondsPerTask).toBe(105.9);
	});

	it("reads an eval's tokens from the list labeled with it, on a page that charts several evals", () => {
		const record = evalPageRecord("frontierphysics");
		const otherEval = {
			...record,
			tokenCounts: { answerTokens: 1, reasoningTokens: 2 },
		};
		const page = `${evalPageOf([otherEval], "critpt-v2")}${evalPageOf([record], "frontierphysics")}`;
		const evalPages = withPage("frontierphysics", page);
		expect(
			rowOf(run({ evalPages }).rows, "frontierphysics")?.tokensPerTask,
		).toBe(140930);
	});
});

/** A prior dataset row, filed under Sonnet at max. */
function priorRow(
	evalId: PriorRow["eval"],
	figures: Partial<PriorRow>,
): PriorRow {
	return {
		family: SONNET.slug,
		effort: "max",
		eval: evalId,
		costPerTaskUsd: 1.5,
		tokensPerTask: 1000,
		secondsPerTask: 7.5,
		...figures,
	};
}

/** Sonnet is off the eval pages, which still chart alpha. */
const SONNET_UNCHARTED = {
	models: [modelRecord(), modelRecord({ who: ALPHA })],
	evalPages: evalPagesOf({ who: ALPHA }),
};

/** Sonnet off the eval pages, and with no output speed on its model page. */
const SONNET_WITHOUT_SPEED = {
	...SONNET_UNCHARTED,
	models: [
		{ ...modelRecord(), intelligenceIndexTimePerTask: null },
		modelRecord({ who: ALPHA }),
	],
};

describe("importAaEvals carried tokens and time", () => {
	it("times a variant's carried tokens at this run's output speed", () => {
		const prior = [priorRow("omniscience", {})];
		const row = rowOf(run({ ...SONNET_UNCHARTED, prior }).rows, "omniscience");
		// 1000 tokens at 285387.1 tokens per 1995.3 s; the prior row had 7.5 s.
		expect([
			row?.costPerTaskUsd,
			row?.tokensPerTask,
			row?.secondsPerTask,
		]).toEqual([0.15182, 1000, 7]);
	});

	it("keeps tokens and time as a pair when AA gives no output speed", () => {
		const prior = [priorRow("omniscience", {})];
		const { rows } = run({ ...SONNET_WITHOUT_SPEED, prior });
		const row = rowOf(rows, "omniscience");
		expect([row?.tokensPerTask, row?.secondsPerTask]).toEqual([1000, 7.5]);
	});

	it("keeps the prior pair over fresh tokens it cannot time", () => {
		const { rows } = run({
			models: SONNET_WITHOUT_SPEED.models,
			evalPages: evalPagesOf({}, { who: ALPHA }),
			prior: [priorRow("omniscience", {})],
		});
		const row = rowOf(rows, "omniscience");
		expect([row?.tokensPerTask, row?.secondsPerTask]).toEqual([1000, 7.5]);
	});
});

describe("importAaEvals carry-forward", () => {
	it("keeps only the cost when AA lists no weighted cost for an eval", () => {
		const prior = [priorRow("omniscience", { costPerTaskUsd: 0.2 })];
		const uncosted = { ...modelRecord(), intelligenceIndexCostPerTask: null };
		const models = [uncosted, modelRecord({ who: ALPHA })];
		const row = rowOf(run({ models, prior }).rows, "omniscience");
		expect([row?.costPerTaskUsd, row?.tokensPerTask]).toEqual([0.2, 15148]);
	});

	it("carries only the cost of an eval whose weighted cost AA dropped, the rest staying fresh", () => {
		const { record, droppedSlug } = recordWithDroppedCost(4);
		expect(droppedSlug).toBe("omniscience");
		const prior = [
			priorRow("omniscience", { costPerTaskUsd: 0.2 }),
			priorRow("aa-briefcase", { costPerTaskUsd: 9.9 }),
		];
		const { rows, carry } = run({ models: [record], prior });
		const row = rowOf(rows, "omniscience");
		expect([row?.costPerTaskUsd, row?.tokensPerTask]).toEqual([0.2, 15148]);
		expect(rowOf(rows, "aa-briefcase")?.costPerTaskUsd).toBe(20.47391);
		expect([carry.costFresh, carry.costCarried]).toEqual([8, 1]);
	});

	it("leaves a figure null when no earlier row had it", () => {
		const row = rowOf(run(SONNET_UNCHARTED).rows, "omniscience");
		expect([row?.tokensPerTask, row?.secondsPerTask]).toEqual([null, null]);
	});

	it("gives the same rows when run again with its own output as the prior", () => {
		const first = run(SONNET_UNCHARTED);
		const again = run({ ...SONNET_UNCHARTED, prior: first.rows });
		expect(again.rows).toEqual(first.rows);
	});
});

describe("importAaEvals carry report", () => {
	it("counts the figures read fresh, carried and missing", () => {
		const prior = [priorRow("omniscience", {})];
		const { carry } = run({ ...SONNET_UNCHARTED, prior });
		expect(carry).toEqual({
			costFresh: 18,
			costCarried: 0,
			figuresFresh: 9,
			figuresCarried: 1,
			withoutFigures: 8,
		});
	});
});

describe("importAaEvals carry report pairs", () => {
	it("counts a carried row with tokens but no time as missing its figures", () => {
		const prior = [priorRow("omniscience", { secondsPerTask: null })];
		const { carry } = run({ ...SONNET_WITHOUT_SPEED, prior });
		expect([carry.figuresCarried, carry.withoutFigures]).toEqual([0, 9]);
	});
});
