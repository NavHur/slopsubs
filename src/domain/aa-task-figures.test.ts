import { Effect } from "effect";
import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { importAaEvals as importAaEvalsEffect } from "./aa-task-figures";
import {
	ALPHA,
	SONNET,
	evalPageOf,
	evalPageRecord,
	evalPagesOf,
	modelRecord,
	pageOf,
} from "./aa-test-pages";
import { AA_EVAL_IDS } from "./enums";
import type { AaEvalId } from "./eval-units";
import type { BenchmarkPoint } from "./model";

const importAaEvals = (...args: Parameters<typeof importAaEvalsEffect>) =>
	Effect.runSync(importAaEvalsEffect(...args));

const catalogOf = (...families: string[]) =>
	new Map(
		families.map((family) => [
			family,
			[{ family, effort: "max" } as BenchmarkPoint],
		]),
	);

type PriorRow = Parameters<typeof importAaEvals>[0]["prior"][number];

type Inputs = {
	models?: object[];
	evalPages?: Map<AaEvalId, string>;
	prior?: PriorRow[];
};

function run({
	models = [modelRecord()],
	evalPages = evalPagesOf({}),
	prior = [],
}: Inputs = {}) {
	return importAaEvals({
		modelPages: [pageOf(models)],
		evalPages,
		byFamily: catalogOf(SONNET.slug, ALPHA.slug),
		prior,
	});
}

const figuresOf = (rows: ReturnType<typeof run>["rows"]) =>
	Object.fromEntries(rows.map((r) => [r.eval, r.costPerTaskUsd]));

const rowOf = (rows: ReturnType<typeof run>["rows"], evalId: string) =>
	rows.find((r) => r.eval === evalId);

/** Sonnet's record on the AA Briefcase page, with other counts if given. */
const briefcaseRecord = (
	counts: { answerTokens: number; reasoningTokens: number } = SONNET
		.tokenCounts["aa-briefcase"],
) => ({ ...evalPageRecord("aa-briefcase"), tokenCounts: counts });

/** Every eval's page listing Sonnet, with `evalId`'s page replaced. */
const withPage = (evalId: AaEvalId, page: string) =>
	new Map<AaEvalId, string>([...evalPagesOf({}), [evalId, page]]);

/** The AA Briefcase page alone, listing the given records. */
const briefcasePage = (...records: object[]) =>
	new Map([["aa-briefcase" as const, evalPageOf(records)]]);

describe("importAaEvals placement", () => {
	it("files a family's one reasoning record that names no effort under the catalog's row", () => {
		const unnamed = { ...modelRecord(), effort: null };
		const { rows } = run({ models: [unnamed] });
		expect(rows.length).toBeGreaterThan(0);
		expect(new Set(rows.map((r) => r.effort))).toEqual(new Set(["max"]));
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
const priorRow = (
	evalId: PriorRow["eval"],
	figures: Partial<PriorRow>,
): PriorRow => ({
	family: SONNET.slug,
	effort: "max",
	eval: evalId,
	costPerTaskUsd: 1.5,
	tokensPerTask: 1000,
	secondsPerTask: 7.5,
	...figures,
});

/** Sonnet is off the eval pages, which still chart alpha. */
const SONNET_UNCHARTED = {
	models: [modelRecord(), modelRecord({ who: ALPHA })],
	evalPages: evalPagesOf({ who: ALPHA }),
};

describe("importAaEvals carry-forward", () => {
	it("keeps a variant's tokens and time as a pair when the eval pages do not chart it, with its cost fresh", () => {
		const prior = [priorRow("omniscience", {})];
		const row = rowOf(run({ ...SONNET_UNCHARTED, prior }).rows, "omniscience");
		expect([
			row?.costPerTaskUsd,
			row?.tokensPerTask,
			row?.secondsPerTask,
		]).toEqual([0.15182, 1000, 7.5]);
	});

	it("keeps only the cost when AA lists no weighted cost for an eval", () => {
		const prior = [priorRow("omniscience", { costPerTaskUsd: 0.2 })];
		const uncosted = { ...modelRecord(), intelligenceIndexCostPerTask: null };
		const models = [uncosted, modelRecord({ who: ALPHA })];
		const row = rowOf(run({ models, prior }).rows, "omniscience");
		expect([row?.costPerTaskUsd, row?.tokensPerTask]).toEqual([0.2, 15148]);
	});

	it("carries only the cost of an eval whose weighted cost AA dropped, the rest staying fresh", () => {
		const record = modelRecord();
		const costs = record.intelligenceIndexCostPerTask;
		const [omniscience] = costs.evaluations.splice(4, 1);
		expect(omniscience.slug).toBe("omniscience");
		costs.cost.total -= omniscience.weightedCostPerTask;
		const prior = [
			priorRow("omniscience", { costPerTaskUsd: 0.2 }),
			priorRow("aa-briefcase", { costPerTaskUsd: 9.9 }),
		];
		const { rows, carry } = run({ models: [record], prior });
		expect(rowOf(rows, "omniscience")?.costPerTaskUsd).toBe(0.2);
		expect(rowOf(rows, "omniscience")?.tokensPerTask).toBe(15148);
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
		const { carry } = run({ ...SONNET_UNCHARTED, prior });
		expect([carry.figuresCarried, carry.withoutFigures]).toEqual([0, 9]);
	});
});

describe("importAaEvals checks", () => {
	it("stops when a record's weighted costs do not add up to its index cost", () => {
		expect(() => run({ models: [modelRecord({ totalCost: 11 })] })).toThrow(
			/weighted costs for claude-sonnet-5-5/,
		);
	});

	it("stops when AA costs an eval the importer does not know", () => {
		const record = modelRecord();
		const costed: { slug: string; weightedCostPerTask: number }[] =
			record.intelligenceIndexCostPerTask.evaluations;
		costed.push({ slug: "brand-new-eval", weightedCostPerTask: 0.1 });
		expect(() => run({ models: [record] })).toThrow(/brand-new-eval/);
	});

	it("stops when the weighted tokens do not add up to the index's output tokens", () => {
		const briefcase = { answerTokens: 38632254, reasoningTokens: 75149736 };
		const evalPages = evalPagesOf({
			tokenCounts: { "aa-briefcase": briefcase },
		});
		expect(() => run({ evalPages })).toThrow(
			/weighted tokens per task for claude-sonnet-5-5/i,
		);
	});

	it("requires a common model for the weighted check on a full page set", () => {
		const evalPages = evalPagesOf({}, { who: ALPHA });
		evalPages.set(
			"omniscience",
			evalPageOf([evalPageRecord("omniscience", { who: ALPHA })]),
		);
		evalPages.set(
			"aa-briefcase",
			evalPageOf([briefcaseRecord({ answerTokens: 1, reasoningTokens: 2 })]),
		);
		expect(() =>
			run({ models: [modelRecord(), modelRecord({ who: ALPHA })], evalPages }),
		).toThrow(
			/no model with all eval counts and a usable index output token total/,
		);
	});

	it("needs an index total for a model with all eval counts", () => {
		const evalPages = evalPagesOf({}, { who: ALPHA });
		evalPages.set(
			"omniscience",
			evalPageOf([evalPageRecord("omniscience", { who: ALPHA })]),
		);
		const alpha = {
			...modelRecord({ who: ALPHA }),
			intelligenceIndexOutputTokensPerTask: null,
		};
		expect(() => run({ models: [modelRecord(), alpha], evalPages })).toThrow(
			/no model with all eval counts and a usable index output token total/,
		);
	});

	it("does not count an all-zero index total as evidence for the weights", () => {
		const alpha = {
			...modelRecord({ who: ALPHA }),
			intelligenceIndexOutputTokensPerTask: { output: 0 },
		};
		const tokenCounts = Object.fromEntries(
			AA_EVAL_IDS.map((id) => [id, { answerTokens: 0, reasoningTokens: 0 }]),
		);
		const evalPages = evalPagesOf({ who: ALPHA, tokenCounts });
		evalPages.set(
			"aa-briefcase",
			evalPageOf([
				evalPageRecord("aa-briefcase", { who: ALPHA, tokenCounts }),
				briefcaseRecord(),
			]),
		);
		expect(() => run({ models: [modelRecord(), alpha], evalPages })).toThrow(
			/no model with all eval counts and a usable index output token total/,
		);
	});

	it("allows a full page set with one checkable model and other incomplete models", () => {
		const evalPages = evalPagesOf({}, { who: ALPHA });
		evalPages.set(
			"omniscience",
			evalPageOf([evalPageRecord("omniscience", { who: ALPHA })]),
		);
		const { carry } = run({
			models: [modelRecord(), modelRecord({ who: ALPHA })],
			evalPages,
		});
		expect(carry.figuresFresh).toBe(17);
	});

	it("reads counts when a model list member's fields are reordered", () => {
		const { name, ...fields } = briefcaseRecord();
		const record = { name, ...fields };
		const { rows } = run({ evalPages: briefcasePage(record) });
		expect(rowOf(rows, "aa-briefcase")?.tokensPerTask).toBe(625176);
	});

	it.each([
		{
			name: ALPHA.slug,
			id: ALPHA.id,
			slug: ALPHA.slug,
			intelligenceIndex: 30,
			tokenCounts: { answerTokens: -1, reasoningTokens: 2 },
		},
		{ slug: ALPHA.slug, tokenCounts: { answerTokens: 1, reasoningTokens: 2 } },
	])("rejects a malformed list member alongside a valid record", (invalid) => {
		expect(() =>
			run({ evalPages: briefcasePage(briefcaseRecord(), invalid) }),
		).toThrow(Schema.SchemaError);
	});

	it("rejects different token counts for the same join id under an alias", () => {
		const alias = {
			...briefcaseRecord({ answerTokens: 1, reasoningTokens: 2 }),
			slug: "renamed-sonnet",
		};
		expect(() =>
			run({ evalPages: briefcasePage(briefcaseRecord(), alias) }),
		).toThrow(`disagree on ${SONNET.id}`);
	});

	it("stops when an eval page lists one record twice with different counts", () => {
		const briefcase = { answerTokens: 1, reasoningTokens: 2 };
		expect(() =>
			run({
				evalPages: briefcasePage(briefcaseRecord(), briefcaseRecord(briefcase)),
			}),
		).toThrow(/disagree on claude-sonnet-5-5/);
	});

	it("rejects another eval's counts on a partial cached run", () => {
		const initialModels = [evalPageRecord("omniscience")];
		for (const record of [
			{ slug: "omniscience", description: "different eval", initialModels },
			{ initialModels, slug: "omniscience" },
		]) {
			const evalPages = new Map([
				["frontierphysics" as const, pageOf([record])],
			]);
			expect(() => run({ evalPages })).toThrow(
				/model lists for frontierphysics/,
			);
		}
	});

	it.each([
		["no model list", pageOf([])],
		["only another eval's list", evalPageOf([], "critpt-v2")],
		["two unlabeled lists", `${evalPageOf([])}${evalPageOf([])}`],
		[
			"two matching lists",
			`${evalPageOf([], "frontierphysics")}${evalPageOf([], "frontierphysics")}`,
		],
	])("stops when an eval page has %s for its eval", (_, page) => {
		const evalPages = withPage("frontierphysics", page);
		expect(() => run({ evalPages })).toThrow(/model lists for frontierphysics/);
	});

	it("takes no rows or scores from an eval page's records", () => {
		const conflicting = { ...evalPageRecord("omniscience"), omniscience: 99 };
		const alpha = evalPageRecord("omniscience", { who: ALPHA });
		const evalPages = new Map([
			["omniscience" as const, evalPageOf([conflicting, alpha])],
		]);
		const { rows } = run({ evalPages });
		expect(new Set(rows.map((r) => r.family))).toEqual(new Set([SONNET.slug]));
		expect(rowOf(rows, "omniscience")?.score).toBe(SONNET.scores.omniscience);
	});

	it("stops when AA's costs are negative, though they add up", () => {
		const weightedCosts = [...SONNET.weightedCosts];
		weightedCosts[0] = -1;
		const totalCost = weightedCosts.reduce((sum, cost) => sum + cost, 0);
		expect(() =>
			run({ models: [modelRecord({ weightedCosts, totalCost })] }),
		).toThrow();
	});

	it("stops when AA's token counts are negative", () => {
		const { answerTokens, reasoningTokens } =
			SONNET.tokenCounts["aa-briefcase"];
		const briefcase = {
			answerTokens: -1,
			reasoningTokens: answerTokens + reasoningTokens + 1,
		};
		const evalPages = evalPagesOf({
			tokenCounts: { "aa-briefcase": briefcase },
		});
		expect(() => run({ evalPages })).toThrow(Schema.SchemaError);
	});

	it("stops when AA's index output tokens are negative", () => {
		const record = modelRecord();
		record.intelligenceIndexOutputTokensPerTask.output = -1;
		expect(() => run({ models: [record] })).toThrow(Schema.SchemaError);
	});

	it("stops when AA's index time makes the output speed overflow", () => {
		const record = modelRecord();
		record.intelligenceIndexTimePerTask = 5e-324;
		expect(() => run({ models: [record] })).toThrow(/not usable/);
	});

	it("stops when AA's index time makes the output speed underflow", () => {
		const record = modelRecord();
		record.intelligenceIndexOutputTokensPerTask.output = Number.MIN_VALUE;
		record.intelligenceIndexTimePerTask = Number.MAX_VALUE;
		expect(() => run({ models: [record] })).toThrow(/not usable/);
	});

	it("stops when AA's index time per task is negative", () => {
		const record = modelRecord();
		record.intelligenceIndexTimePerTask = -1;
		expect(() => run({ models: [record] })).toThrow(Schema.SchemaError);
	});

	it("stops when an eval page splits one record's tokens two ways, though they sum alike", () => {
		const { answerTokens, reasoningTokens } =
			SONNET.tokenCounts["aa-briefcase"];
		const briefcase = {
			answerTokens: answerTokens + 1,
			reasoningTokens: reasoningTokens - 1,
		};
		expect(() =>
			run({
				evalPages: briefcasePage(briefcaseRecord(), briefcaseRecord(briefcase)),
			}),
		).toThrow(/disagree on claude-sonnet-5-5/);
	});

	it("stops when AA costs one eval twice, though the costs add up", () => {
		const record = modelRecord();
		const costs = record.intelligenceIndexCostPerTask;
		costs.evaluations.push({ ...costs.evaluations[0] });
		costs.cost.total += costs.evaluations[0].weightedCostPerTask;
		expect(() => run({ models: [record] })).toThrow(
			/costs aa-briefcase twice for claude-sonnet-5-5/,
		);
	});

	it("reads a record listed twice alike whatever order its counts' keys come in", () => {
		const { answerTokens, reasoningTokens } =
			SONNET.tokenCounts["aa-briefcase"];
		const reversed = briefcaseRecord({ reasoningTokens, answerTokens });
		const { rows } = run({
			evalPages: briefcasePage(briefcaseRecord(), reversed),
		});
		expect(rowOf(rows, "aa-briefcase")?.tokensPerTask).toBe(625176);
	});

	it("stops when two records for one model differ in id", () => {
		const twin = modelRecord({ who: { ...SONNET, id: ALPHA.id } });
		expect(() => run({ models: [modelRecord(), twin] })).toThrow(
			/disagree on claude-sonnet-5-5/,
		);
	});

	it("stops when two records for one model differ in output speed", () => {
		const slower = { ...modelRecord(), intelligenceIndexTimePerTask: 4000 };
		expect(() => run({ models: [modelRecord(), slower] })).toThrow(
			/disagree on claude-sonnet-5-5/,
		);
	});

	it("stops when two records for one model differ in index output tokens", () => {
		const twin = {
			...modelRecord(),
			intelligenceIndexOutputTokensPerTask: { output: 1 },
		};
		expect(() => run({ models: [modelRecord(), twin] })).toThrow(
			/disagree on claude-sonnet-5-5/,
		);
	});
});

describe("importAaEvals guards", () => {
	it("stops when no row has a fresh cost", () => {
		const models = [{ ...modelRecord(), intelligenceIndexCostPerTask: null }];
		expect(() => run({ models })).toThrow(/no fresh cost/i);
	});

	it("stops when no row has fresh tokens", () => {
		expect(() => run({ evalPages: evalPagesOf() })).toThrow(/no fresh tokens/i);
	});

	it("stops when no model page row matches the catalog", () => {
		const models = [modelRecord({ who: { ...ALPHA, slug: "unlisted" } })];
		expect(() => run({ models })).toThrow(/No eval rows matched the catalog/);
	});
});

describe("importAaEvals empty pages", () => {
	it("stops when the model pages carry no records", () => {
		expect(() => run({ models: [] })).toThrow(/No model records in the page/);
	});
});
