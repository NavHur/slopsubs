import type { Plan } from "#/domain/model";
import type {
	PlanGap,
	RankedRecommendation as Ranked,
} from "#/domain/recommend";
import { familyName } from "./families";
import { ANY_FAMILIES, type FitInputs } from "./fit";
import { eitherOf } from "./verdictCopy";

/** The flagships the week could be priced for, which a plan that is left out
 * runs none of: "Opus 5.6 or Fable 5.2 at this effort". */
export function pricedFlagships({ priced }: Ranked): string {
	const families =
		priced.length > 0 ? priced.map((p) => p.family) : ANY_FAMILIES;
	const effort = priced.length > 0 ? " at this effort" : "";
	return `${eitherOf(families.map(familyName))}${effort}`;
}

function flagshipGaps(result: Ranked): string[] {
	return labelled(
		`Without ${pricedFlagships(result)}`,
		result.gaps.map((g) => g.plan),
	);
}

function gapLines(gaps: readonly PlanGap[]): string[] {
	const byReason = Map.groupBy(gaps, (g) => `${g.gap}:${g.family}`);
	return [...byReason.values()].map((group) => {
		const { family, gap } = group[0];
		const plans = planList(group.map((g) => g.plan));
		return gap === "model"
			? `Without ${familyName(family)}: ${plans}.`
			: `Without ${familyName(family)} at this effort: ${plans}.`;
	});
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

/** The plans the answer doesn't weigh, a line for each reason. */
export function leftOut(
	result: Ranked,
	{ any, have }: Pick<FitInputs, "any"> & Partial<Pick<FitInputs, "have">>,
): string[] {
	const { apiCheaper, fits, cheapestOverBudget, overBudget } = result;
	const answered = !apiCheaper && fits.length === 0 && cheapestOverBudget?.plan;
	// The visitor's own plan has its box whatever the budget, once it is sized.
	const own = result.reaches.find(({ plan }) => plan.id === have)?.plan;
	return [
		...(any ? flagshipGaps(result) : gapLines(result.gaps)),
		...labelled("With no known cap yet", result.unsized),
		...labelled(
			"Over your budget",
			overBudget.filter((plan) => plan !== answered && plan !== own),
		),
	];
}
