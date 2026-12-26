import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import { recommendPlans } from "#/domain/recommend";
import { familyId, planId } from "#/domain/test-ids";
import { type FitSearch, fitInputs, fitWorkload, planValues } from "./fit";
import { type ChartPick, chartPick, isPickShown, pickPatch } from "./fitCharts";
import { showInChartsLabel } from "./fitCopy";
import {
	hiddenReasoning,
	parseViewSearch,
	selectedFamilies,
	selectedPlans,
	type ViewSearch,
} from "./view";

const opus = familyId("claude-opus-5-6");
const astra = familyId("gpt-6-3-astra");
const fable = familyId("claude-fable-5-2");

/** The pick for quiz answers, on the default benchmark. */
function pickFor(fit: FitSearch): ChartPick | null {
	const inputs = fitInputs(fit);
	const result = Effect.runSync(
		recommendPlans({
			plans: planValues(false),
			points: leaderboards.intelligence.models,
			workload: fitWorkload(inputs),
		}),
	);
	return chartPick(result, inputs);
}

function required(pick: ChartPick | null): ChartPick {
	if (!pick) throw new Error("expected plans to fit");
	return pick;
}

/** What the side panel shows once the pick's patch is in the URL. */
function shownAfter(pick: ChartPick, search: Partial<ViewSearch> = {}) {
	return selection({ ...search, ...pickPatch(pick, selection(search)) });
}

function selection(search: Partial<ViewSearch>) {
	const view = parseViewSearch(search);
	return {
		plans: selectedPlans(view),
		families: selectedFamilies(view),
		api: view.api,
		hiddenReasoning: hiddenReasoning(view),
	};
}

describe("chartPick", () => {
	it("takes the three cheapest plans that fit and the chosen model", () => {
		// $50 a week of Astra: four plans fit, ChatGPT Plus cheapest.
		const pick = required(pickFor({ models: [astra], amount: 50 }));
		expect(pick).toEqual({
			plans: ["chatgpt-plus", "chatgpt-pro-100", "chatgpt-pro-200"],
			fitCount: 4,
			effort: null,
			families: [astra],
		});
		expect(showInChartsLabel(pick, false)).toBe(
			"Show the 3 cheapest in the charts",
		);
	});

	it("names no cap when every plan that fits is shown", () => {
		const pick = required(pickFor({ budget: 100 }));
		expect(pick.fitCount).toBeLessThanOrEqual(3);
		expect(pick.plans).toHaveLength(pick.fitCount);
		expect(showInChartsLabel(pick, false)).toBe("Show these in the charts");
	});

	it("keeps the shown models when any flagship will do", () => {
		expect(required(pickFor({ any: true })).families).toBe("kept");
	});

	it("offers nothing when no plan fits", () => {
		expect(pickFor({ models: [fable], amount: 5000 })).toBeNull();
	});
});

describe("isPickShown", () => {
	it("holds once the pick is in the URL, over any earlier view", () => {
		const pick = required(pickFor({ models: [opus, fable] }));
		const earlier = { families: ["gpt-6-3-astra"], api: false };
		expect(isPickShown(pick, shownAfter(pick, earlier))).toBe(true);
		expect(showInChartsLabel(pick, true)).toBe("Shown in the charts");
	});

	it("lapses when a plan, a model or API prices change", () => {
		const pick = required(pickFor({}));
		const shown = shownAfter(pick);
		const otherPlan = planId("opencode-go");
		expect(
			isPickShown(pick, { ...shown, plans: [...shown.plans, otherPlan] }),
		).toBe(false);
		expect(isPickShown(pick, { ...shown, families: [opus, fable] })).toBe(
			false,
		);
		expect(isPickShown(pick, { ...shown, api: false })).toBe(false);
	});

	it("shows a hidden effort the visitor answered with", () => {
		// Non-reasoning Luna: its tasks price at that effort.
		const pick = required(
			pickFor({
				models: ["gpt-6-luna"],
				unit: "tasks",
				amount: 50,
				effort: "none",
			}),
		);
		const earlier = selection({});
		expect(earlier.hiddenReasoning).toEqual(["none"]);
		expect(isPickShown(pick, earlier)).toBe(false);
		expect(isPickShown(pick, shownAfter(pick))).toBe(true);
		expect(
			shownAfter(pick, { hideReasoning: ["none", "low"] }).hiddenReasoning,
		).toEqual(["low"]);
	});
});

it("leaves the reasoning filter alone for a week in API dollars", () => {
	// An effort can stay in the answers from an earlier choice of tasks.
	const pick = required(pickFor({ unit: "apiUsd", effort: "none" }));
	const patch = pickPatch(pick, selection({}));
	expect(patch).not.toHaveProperty("hideReasoning");
	expect(isPickShown(pick, shownAfter(pick))).toBe(true);
});

it("leaves the reasoning filter alone for a model priced at its only effort", () => {
	const pick = required(
		pickFor({ models: ["step-5"], unit: "tasks", amount: 5, effort: "none" }),
	);
	expect(pickPatch(pick, selection({}))).not.toHaveProperty("hideReasoning");
});

describe("isPickShown over the shown models", () => {
	it("keeps implicit Muse models when Any flagship replaces Muse Everyday", () => {
		const search = { plans: ["muse-code-everyday"] };
		const pick = required(pickFor({ any: true }));
		expect(shownAfter(pick, search).families).toEqual(
			selection(search).families,
		);
	});

	it("ignores the shown models when any flagship will do", () => {
		const pick = required(pickFor({ any: true }));
		const shown = shownAfter(pick, { families: [fable] });
		expect(shown.families).toEqual([fable]);
		expect(isPickShown(pick, shown)).toBe(true);
	});

	it("does not hold for the page's default view", () => {
		const view = parseViewSearch({});
		const pick = required(pickFor({}));
		expect(
			isPickShown(pick, {
				plans: selectedPlans(view),
				families: selectedFamilies(view),
				api: view.api,
				hiddenReasoning: hiddenReasoning(view),
			}),
		).toBe(false);
	});
});
