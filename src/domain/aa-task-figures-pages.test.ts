import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import {
	run,
	rowOf,
	briefcaseRecord,
	withPage,
	briefcasePage,
} from "./aa-task-figures-test-fixtures";
import {
	ALPHA,
	SONNET,
	evalPageOf,
	evalPageRecord,
	modelRecord,
	pageOf,
} from "./aa-test-pages";

describe("importAaEvals list members", () => {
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
});

describe("importAaEvals eval page lists", () => {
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
});

describe("importAaEvals eval page records", () => {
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
		).toThrow(Schema.SchemaError);
	});
});
