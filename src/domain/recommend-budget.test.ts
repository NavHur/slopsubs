import { describe, expect, it } from "vite-plus/test";
import type { Workload } from "./recommend";
import {
	opus,
	fable,
	pro,
	max,
	recommend,
	apiUsd,
	ranked,
} from "./recommend-test-fixtures";

describe("recommendPlans budget", () => {
	it("sets aside plans above the budget", () => {
		const result = ranked(
			recommend([pro, max], { ...apiUsd(100, [opus]), monthlyBudgetUsd: 50 }),
		);
		expect(result.fits.map((f) => f.plan.id)).toEqual(["pro"]);
		expect(result.overBudget.map((p) => p.id)).toEqual(["max"]);
	});

	it("offers the cheapest over-budget plan that still fits", () => {
		const result = ranked(
			recommend([pro, max], { ...apiUsd(500, [opus]), monthlyBudgetUsd: 10 }),
		);
		expect(result.fits).toEqual([]);
		expect(result.monthlyBudgetUsd).toBe(10);
		expect(result.cheapestOverBudget).toMatchObject({ plan: { id: "max" } });
	});

	it("compares paying per token with the over-budget plan when none is in budget", () => {
		// $1 a week of Opus is $4.33 a month: under Pro's $20, over a $4 budget.
		const light = ranked(
			recommend([pro], { ...apiUsd(1, [opus]), monthlyBudgetUsd: 4 }),
		);
		expect(light.fits).toEqual([]);
		expect(light.cheapestOverBudget).toMatchObject({ plan: { id: "pro" } });
		expect(light.apiCheaper).toBe(true);
		const heavy = ranked(
			recommend([pro], { ...apiUsd(100, [opus]), monthlyBudgetUsd: 4 }),
		);
		expect(heavy.apiCheaper).toBe(false);
	});
});

describe("recommendPlans without an over-budget fit", () => {
	it("keeps the budget when no plan above it fits either", () => {
		const result = ranked(
			recommend([pro, max], { ...apiUsd(5000, [opus]), monthlyBudgetUsd: 50 }),
		);
		expect(result.cheapestOverBudget).toBeNull();
		expect(result.monthlyBudgetUsd).toBe(50);
		expect(result.short).toMatchObject([{ plan: { id: "pro" } }]);
	});

	it("has no budget to keep without one", () => {
		expect(
			ranked(recommend([pro], apiUsd(5, [opus]))).monthlyBudgetUsd,
		).toBeNull();
	});

	it("offers no over-budget plan without a budget", () => {
		expect(
			ranked(recommend([pro], apiUsd(5000, [opus]))).cheapestOverBudget,
		).toBeNull();
	});

	it("runs an any-model week on whichever model each plan serves best", () => {
		const any: Workload = {
			models: { kind: "any", families: [fable, opus] },
			usage: { unit: "apiUsd", apiUsdPerWeek: 500 },
			monthlyBudgetUsd: null,
		};
		const result = ranked(recommend([max], any));
		expect(result.fits).toMatchObject([{ families: [opus] }]);
	});
});
