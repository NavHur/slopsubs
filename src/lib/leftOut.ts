import type { Plan, PlanId } from "#/domain/model";
import type {
	PlanGap,
	RankedRecommendation as Ranked,
} from "#/domain/recommend";
import type { FitInputs } from "./fit";
import { costMissing, lackedModels } from "./questionCopy";

/** Why a plan's models have no cost, naming where only if it is so for all. */
function noCost({ plan }: PlanGap, { unpriced }: Ranked): string {
	const runs = new Set(plan.families);
	const own = unpriced.filter(({ family }) => runs.has(family));
	const [where, ...others] = new Set(own.map(costMissing));
	const reason = "With no cost for their models";
	return where && others.length === 0 ? `${reason} ${where}` : reason;
}

/** The plans that can't be weighed on the week, a line for each reason. */
function gapLines(
	gaps: readonly PlanGap[],
	result: Ranked,
	inputs: Pick<FitInputs, "models" | "split">,
): string[] {
	const byReason = Map.groupBy(gaps, (gap) =>
		gap.gap === "cost"
			? noCost(gap, result)
			: `Without ${lackedModels(gap, result, inputs)}`,
	);
	return [...byReason].flatMap(([reason, group]) =>
		labelled(
			reason,
			group.map(({ plan }) => plan),
		),
	);
}

/**
 * Plans named briefly: a vendor's several plans as "Codex (4 plans)", a lone
 * one by its own label, so a list across every vendor stays readable.
 */
function planList(plans: readonly Plan[]): string {
	const byVendor = Map.groupBy(plans, (plan) => plan.vendor);
	return [...byVendor]
		.map(([vendor, group]) =>
			group.length > 1 ? `${vendor} (${group.length} plans)` : group[0].label,
		)
		.join(", ");
}

function labelled(prefix: string, plans: readonly Plan[]): string[] {
	return plans.length > 0 ? [`${prefix}: ${planList(plans)}.`] : [];
}

/** The plans that aren't listed, a line for each reason. */
export function leftOut(
	result: Ranked,
	inputs: Pick<FitInputs, "models" | "split">,
	listed: readonly Plan[] = [],
): string[] {
	const ids = new Set<PlanId>(listed.map(({ id }) => id));
	function isLeftOut({ id }: Plan): boolean {
		return !ids.has(id);
	}
	return [
		...gapLines(
			result.gaps.filter(({ plan }) => isLeftOut(plan)),
			result,
			inputs,
		),
		...labelled("With no known cap yet", result.unsized.filter(isLeftOut)),
		...labelled("Over your budget", result.overBudget.filter(isLeftOut)),
	];
}
