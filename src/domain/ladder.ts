import type { Plan } from "./model";
import { byPrice, payOffStart, paysOff, type PlanReach } from "./pay-off";

/**
 * The cheapest way to cover weeks up to `to` times this one: a plan, or null
 * for paying per token. Each step starts where the one before it ends.
 */
export type LadderStep<Reach extends PlanReach = PlanReach> = {
	plan: Plan | null;
	to: number;
	/** The plan whose cap ends the step; null where a price ends it. */
	cappedBy: Reach | null;
};

/**
 * What covers a week for the least money, at every size of week: up to the
 * last step's end some plan covers it, and past it none does.
 */
export function priceLadder<Reach extends PlanReach>(
	reaches: readonly Reach[],
	apiUsdPerMonth: number,
): LadderStep<Reach>[] {
	let reached = 0;
	const rising = [...reaches]
		.sort(byPrice)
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
function stepsTo<Reach extends PlanReach>(
	reach: Reach,
	apiUsdPerMonth: number,
): LadderStep<Reach>[] {
	const { plan, weeks } = reach;
	if (!paysOff(reach, apiUsdPerMonth))
		return [{ plan: null, to: weeks, cappedBy: reach }];
	const paidOff = payOffStart(plan, apiUsdPerMonth);
	return [
		{ plan: null, to: paidOff, cappedBy: null },
		{ plan, to: weeks, cappedBy: reach },
	];
}
