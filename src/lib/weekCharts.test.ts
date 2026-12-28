import { describe, expect, it } from "vite-plus/test";
import type { Plan } from "#/domain/model";
import {
	apiUsd,
	big,
	fable,
	max,
	opus,
	plan,
	point,
	POINTS,
	pro,
	recommend,
	reported,
	small,
	sonnet,
	tasks,
} from "#/domain/recommend-test-fixtures";
import {
	type ChartPick,
	type ChartSelection,
	chartPick,
	isPickShown,
	pickPatch,
} from "./weekCharts";

/** $200 a month, $5,000 a week of Opus. */
const wide = plan("wide", {
	monthlyPriceUsd: 200,
	reportedCap: reported({ [opus]: 5000 }),
});

/** $30 a month, $300 a week of Fable and nothing else. */
const fableOnly = plan("fable-only", {
	monthlyPriceUsd: 30,
	families: [fable],
	reportedCap: reported({ [fable]: 300 }),
});

/** Charts that show other plans and models, with API prices off. */
const ELSEWHERE: ChartSelection = {
	plans: [small.id],
	families: [sonnet],
	api: false,
	hiddenReasoning: ["low", "high"],
};

function required(pick: ChartPick | null): ChartPick {
	if (!pick) throw new Error("expected plans to fit");
	return pick;
}

/** The pick for $50 a week of Opus, or on any of two flagships. */
function pickFor(plans: readonly Plan[], { any = false } = {}) {
	const chosen = apiUsd(50, [opus]);
	const week = any
		? { ...chosen, models: { kind: "any" as const, families: [opus, fable] } }
		: chosen;
	return required(chartPick(recommend(plans, week), { any, effort: "high" }));
}

/** What the charts show once the pick's patch is in the URL. */
function shownAfter(pick: ChartPick, shown: ChartSelection): ChartSelection {
	const { plans, families, api, hideReasoning } = pickPatch(pick, shown);
	expect(api).toBe(true);
	return {
		plans: [pro, big, max, wide, fableOnly]
			.map(({ id }) => id)
			.filter((id) => plans?.includes(id)),
		families: [opus, fable, sonnet].filter((id) => families?.includes(id)),
		api: true,
		hiddenReasoning: hideReasoning ?? shown.hiddenReasoning,
	};
}

describe("what the week puts in the charts", () => {
	it("is the answer when only plans over the budget hold the week", () => {
		const week = { ...apiUsd(50, [opus]), monthlyBudgetUsd: 5 };
		const result = recommend([max, pro], week);
		const pick = chartPick(result, { any: false, effort: "high" });
		expect(pick).toMatchObject({ plans: [pro.id], fitCount: 1 });
	});

	it("is the three cheapest plans that cover it, and its model", () => {
		expect(pickFor([wide, max, small, big, pro])).toEqual({
			plans: [pro.id, big.id, max.id],
			fitCount: 4,
			families: [opus],
			keepsOthers: false,
			effort: null,
		});
	});

	it("is every plan that covers it when there are no more than three", () => {
		expect(pickFor([max, small, pro])).toMatchObject({
			plans: [pro.id, max.id],
			fitCount: 2,
		});
	});

	it("is the models its plans were sized on when any flagship will do", () => {
		expect(pickFor([pro, fableOnly], { any: true })).toMatchObject({
			families: [opus, fable],
			keepsOthers: true,
		});
		expect(pickFor([pro], { any: true }).families).toEqual([opus]);
	});

	it("is nothing when no plan covers it", () => {
		const result = recommend([pro], apiUsd(5000, [opus]));
		expect(chartPick(result, { any: false, effort: "high" })).toBeNull();
	});
});

describe("whether the charts show the week's plans", () => {
	it("holds once they are put there, over any earlier view", () => {
		const pick = pickFor([pro, max]);
		expect(isPickShown(pick, ELSEWHERE)).toBe(false);
		const shown = shownAfter(pick, ELSEWHERE);
		expect(shown).toMatchObject({ plans: [pro.id, max.id], families: [opus] });
		expect(isPickShown(pick, shown)).toBe(true);
	});

	it("lapses when a plan, a model or API prices change", () => {
		const pick = pickFor([pro, max]);
		const shown = shownAfter(pick, ELSEWHERE);
		for (const change of [
			{ plans: [...shown.plans, big.id] },
			{ families: [opus, fable] },
			{ api: false },
		])
			expect(isPickShown(pick, { ...shown, ...change })).toBe(false);
	});

	it("keeps other models beside the flagships its plans were sized on", () => {
		const pick = pickFor([pro], { any: true });
		const shown = shownAfter(pick, ELSEWHERE);
		expect(shown.families).toEqual([opus, sonnet]);
		expect(isPickShown(pick, shown)).toBe(true);
		expect(isPickShown(pick, { ...shown, families: [sonnet] })).toBe(false);
	});
});

/** The pick for ten tasks a week of Opus at high effort. */
function tasksPick(points = POINTS) {
	const result = recommend([pro], tasks(10, [opus]), points);
	return required(chartPick(result, { any: false, effort: "high" }));
}

describe("the efforts hidden in the charts", () => {
	it("show the one the week was priced at", () => {
		const pick = tasksPick();
		const shown = shownAfter(pick, ELSEWHERE);
		expect(shown.hiddenReasoning).toEqual(["low"]);
		expect(isPickShown(pick, shown)).toBe(true);
		expect(isPickShown(pick, { ...shown, hiddenReasoning: ["high"] })).toBe(
			false,
		);
	});

	it("stay as they are for a week in API dollars, which has no effort", () => {
		expect(pickPatch(pickFor([pro]), ELSEWHERE)).not.toHaveProperty(
			"hideReasoning",
		);
	});

	it("stay as they are for a model priced at its only effort", () => {
		const pick = tasksPick([point(opus, 2, "default")]);
		expect(pickPatch(pick, ELSEWHERE)).not.toHaveProperty("hideReasoning");
	});
});
