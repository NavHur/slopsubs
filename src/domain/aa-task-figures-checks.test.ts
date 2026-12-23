import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import {
	run,
	rowOf,
	briefcaseRecord,
	briefcasePage,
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
});

describe("importAaEvals weight checks", () => {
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
});

describe("importAaEvals partial checks", () => {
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
});

describe("importAaEvals negative figures", () => {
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
});

describe("importAaEvals output speed", () => {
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
});

describe("importAaEvals duplicate records", () => {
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
});

describe("importAaEvals differing records", () => {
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
