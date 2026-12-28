import type * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";
import { plans as catalog } from "#/data";
import { FRONTIER_FAMILIES } from "./families";
import { ANY_FAMILIES, fitInputs, MORE_FIT_FAMILIES } from "./fit";
import { AUTO, DEFAULT_PLANS } from "./linkedPicks";
import { drawnFamilies } from "./picks";
import { linkSearch, parseViewSearch } from "./view";

const [opus] = ANY_FAMILIES;
const [haiku] = MORE_FIT_FAMILIES;
/** A Muse plan and another lab's, and the Muse models beyond the frontier. */
const musePlan = catalog.find(({ lab }) => lab === "meta");
const otherPlan = catalog.find(({ lab }) => lab !== "meta");
const MUSE = (musePlan?.families ?? []).filter(
	(family) => !FRONTIER_FAMILIES.some((each) => each === family),
);

/** What a link opens with: its plans, the week's models and the charts'. */
function opened(search: Record<string, Schema.Json>) {
	const { plans, families, fit } = parseViewSearch(search);
	const { models } = fitInputs(fit);
	return { plans, models, drawn: drawnFamilies(families, { models }) };
}

describe("a link that names no plan or model", () => {
	it("leaves both to the week, whatever its week is", () => {
		const week = { any: true, unit: "tasks", amount: 40 };
		for (const search of [
			{},
			{ fit: week },
			{ fit: week, promos: false },
			{ chart: "plan-fit" },
		])
			expect(parseViewSearch(search)).toMatchObject({
				plans: AUTO,
				families: AUTO,
			});
	});

	it("opens what its charts drew before the week picked, if it sets them", () => {
		const links: Parameters<typeof opened>[0][] = [
			{ benchmark: "omniscience" },
			{ fit: { unit: "tasks", amount: 40 }, benchmark: "omniscience" },
			{ scale: "linear" },
			{ chart: "ranked-cost" },
			{ api: false },
			{ promos: false },
			{ hideReasoning: [] },
		];
		for (const search of links) {
			const { plans, drawn } = opened(search);
			expect(plans).toEqual(DEFAULT_PLANS);
			expect(new Set(drawn)).toEqual(new Set(FRONTIER_FAMILIES));
		}
	});
});

describe("a link that names plans", () => {
	it("compares them, on the models that its charts drew", () => {
		const named = [otherPlan?.id ?? ""];
		const { plans: compared, drawn } = opened({ plans: named });
		expect(compared).toEqual(named);
		expect(new Set(drawn)).toEqual(new Set(FRONTIER_FAMILIES));
	});

	it.skipIf(!musePlan)("draws every Muse model beside a Muse plan only", () => {
		const muse = opened({ plans: [musePlan?.id ?? ""] }).drawn;
		expect(muse).toEqual(expect.arrayContaining(MUSE));
		const others = new Set<string>(
			opened({ plans: [otherPlan?.id ?? ""] }).drawn,
		);
		expect(MUSE.filter((family) => others.has(family))).toEqual([]);
	});
});

describe("a link that names models", () => {
	it("has them run the week, any one of them all of it", () => {
		const search = { families: [opus, haiku] };
		const { models, drawn } = opened(search);
		expect(new Set(models)).toEqual(new Set([opus, haiku]));
		expect(new Set(drawn)).toEqual(new Set([opus, haiku]));
		expect(fitInputs(parseViewSearch(search).fit).split).toBe(false);
	});

	it("draws them beside a week that already names others", () => {
		const { models, drawn } = opened({
			families: [haiku],
			fit: { models: [opus] },
		});
		expect(models).toEqual([opus]);
		expect(drawn).toEqual([haiku]);
	});

	it("leaves the charts to the week when both name the same", () => {
		const { families } = parseViewSearch({
			families: [...ANY_FAMILIES],
			fit: { any: true, amount: 640 },
		});
		expect(families).toBe(AUTO);
	});
});

it("loads a model that a link repeats once", () => {
	expect(opened({ fit: { among: [opus, opus] } }).models).toEqual([opus]);
});

describe("a link that leaves one of its lists to the week", () => {
	it("leaves the other one to it as well, unless it names that", () => {
		expect(parseViewSearch({ plans: AUTO, scale: "linear" })).toMatchObject({
			plans: AUTO,
			families: AUTO,
		});
		expect(
			parseViewSearch({ families: AUTO, plans: [otherPlan?.id ?? ""] }),
		).toMatchObject({
			plans: [otherPlan?.id ?? ""],
			families: AUTO,
			fit: undefined,
		});
	});
});

it.each([
	[{}],
	[{ fit: { any: true, amount: 640 } }],
	[{ scale: "linear" }],
	[{ plans: AUTO, scale: "linear" }],
	[{ plans: [] }],
	[{ families: [] }],
	[{ plans: [otherPlan?.id ?? ""], families: [haiku] }],
	[{ families: [haiku], fit: { models: [opus], have: otherPlan?.id ?? "" } }],
	[{ fit: { among: [haiku, opus], unit: "tasks" }, benchmark: "omniscience" }],
])("opens %j the same when it is written out and read again", (search) => {
	const view = parseViewSearch(search);
	expect(parseViewSearch(view)).toEqual(view);
	expect(parseViewSearch(linkSearch(view))).toEqual(view);
});
