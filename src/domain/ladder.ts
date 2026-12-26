import type { Plan } from "./model";
import { payOffStart, paysOff, type PlanReach } from "./pay-off";

/**
 * The cheapest way to cover weeks up to `to` times this one: a plan, or null
 * for paying per token. Each step starts where the one before it ends.
 */
export type LadderStep = { plan: Plan | null; to: number };

/**
 * What covers a week for the least money, at every size of week: up to the
 * last step's end some plan covers it, and past it none does.
 */
export function priceLadder(
	reaches: readonly PlanReach[],
	apiUsdPerMonth: number,
): LadderStep[] {
	const byPrice = [...reaches].sort(
		(a, b) =>
			a.plan.monthlyPriceUsd - b.plan.monthlyPriceUsd || b.weeks - a.weeks,
	);
	let reached = 0;
	const rising = byPrice
		.flatMap((reach) => stepsTo(reach, apiUsdPerMonth))
		.filter(({ to }) => {
			if (to <= reached) return false;
			reached = to;
			return true;
		});
	// Paying per token up to one plan and on to the next is a single step.
	return rising.filter(
		(step, i) => step.plan !== null || rising[i + 1]?.plan !== null,
	);
}

/** One plan's weeks: paying per token until its price pays off, then it. */
function stepsTo(reach: PlanReach, apiUsdPerMonth: number): LadderStep[] {
	const { plan, weeks } = reach;
	if (!paysOff(reach, apiUsdPerMonth)) return [{ plan: null, to: weeks }];
	return [
		{ plan: null, to: payOffStart(plan, apiUsdPerMonth) },
		{ plan, to: weeks },
	];
}
