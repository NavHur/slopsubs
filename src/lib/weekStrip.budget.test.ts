// Over the pinned data, the run under the handle is what the answer names.

import { Effect } from "effect";
import { expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import { recommendPlans } from "#/domain/recommend";
import { fitInputs, fitWorkload, planValues } from "./fit";
import { weekAnswer } from "./weekCopy";
import { priceStrip } from "./weekStrip";

function week(amount: number, budget: number | null) {
	const inputs = fitInputs({
		unit: "apiUsd",
		amount,
		budget: budget ?? undefined,
	});
	const result = Effect.runSync(
		recommendPlans({
			plans: planValues(false),
			points: leaderboards.intelligence.models,
			workload: fitWorkload(inputs),
		}),
	);
	if (result.kind !== "ranked") throw new Error(`unexpected ${result.kind}`);
	const answer = weekAnswer(result, inputs, "Intelligence Index");
	const strip = priceStrip(result, amount);
	const current = strip.segments.find((segment) => segment.current);
	if (!current) throw new Error("no current run");
	return { result, answer, strip, current };
}

type Week = ReturnType<typeof week>;

/** What the answer names, as the strip's run for it should be. */
function named({ result, answer }: Week) {
	const budget = result.monthlyBudgetUsd ?? Infinity;
	if (answer.name === "Pay per token")
		return { covers: null, overBudget: result.apiUsdPerMonth > budget };
	const { verdict } = answer;
	if (verdict?.kind !== "fits") return { covers: "none", overBudget: false };
	const overBudget = verdict.plan.monthlyPriceUsd > budget;
	return { covers: verdict.plan, overBudget };
}

it.each([
	["a plan within the budget", 250, null],
	["a plan over the budget", 250, 1],
	["paying per token within it", 1, 10],
	["paying per token over it", 1, 1],
	["no plan", 1e9, 30],
])("draws %s under the handle", (_, amount, budget) => {
	const shown = week(amount, budget);
	expect(shown.current).toMatchObject(named(shown));
});

it("agrees with the answer at every size and budget", () => {
	for (const amount of [1, 5, 20, 50, 100, 250, 1000, 5000, 1e5])
		for (const budget of [null, 1, 10, 30, 100, 500]) {
			const shown = week(amount, budget);
			expect(shown.current, `$${amount}, ${budget}`).toMatchObject(
				named(shown),
			);
		}
});

function ends({ strip }: Week) {
	return strip.segments.map(({ to }) => to);
}

it("keeps its runs and scale when the budget changes", () => {
	const [open, held] = [week(250, null), week(250, 30)];
	expect(held.strip.scale).toEqual(open.strip.scale);
	// Paying per token may also break where the budget is spent.
	expect(ends(held)).toEqual(expect.arrayContaining(ends(open)));
});

it("inks only what the budget pays for", () => {
	const { result, strip } = week(1, 1);
	const budget = 1;
	const plans = strip.segments.flatMap(({ covers, overBudget }) =>
		covers && covers !== "none" ? [{ covers, overBudget }] : [],
	);
	expect(plans.map(({ overBudget }) => overBudget)).toEqual(
		plans.map(({ covers }) => covers.monthlyPriceUsd > budget),
	);
	const perToken = strip.segments.filter(({ covers }) => covers === null);
	expect(result.apiUsdPerMonth).toBeGreaterThan(budget);
	expect(perToken.map(({ overBudget }) => overBudget)).toContain(true);
});
