// The plans and models the page compares: the visitor's own, or what the page
// picks for the week.

import type { FamilyId, Plan } from "#/domain/model";
import type { RankedRecommendation, Recommendation } from "#/domain/recommend";
import { COVERED_FAMILIES } from "./families";
import type { FitInputs } from "./fit";
import { AUTO, DEFAULT_PLANS, type Picks } from "./linkedPicks";

/** How many plans the page puts beside the one it answers with. */
const OTHERS = 2;

type Reach = RankedRecommendation["reaches"][number];

/** The plans that cost nearest to a price; of two as near, the larger first. */
function byDistance(usd: number, reaches: readonly Reach[]): Reach[] {
	function distance({ plan }: Reach): number {
		return Math.abs(plan.monthlyPriceUsd - usd);
	}
	return [...reaches].sort(
		(a, b) => distance(a) - distance(b) || b.weeks - a.weeks,
	);
}

/** The vendors' cheapest plans, for a week that no plan's size is known for. */
function cheapestOfVendors(unsized: readonly Plan[]): Plan[] {
	const byPrice = [...unsized].sort(
		(a, b) => a.monthlyPriceUsd - b.monthlyPriceUsd,
	);
	return [...Map.groupBy(byPrice, (plan) => plan.vendor).values()]
		.flatMap((group) => group.slice(0, 1))
		.slice(0, OTHERS + 1);
}

/** Orders plans by how much they hold; of two that hold the same, the cheaper
 * first. */
function mostFirst(a: Reach, b: Reach): number {
	return b.weeks - a.weeks || a.plan.monthlyPriceUsd - b.plan.monthlyPriceUsd;
}

/** What to put beside a plan: what the other vendors that hold most give for
 * about its price, then the nearest prices left, its own vendor's too. */
function beside({ plan: { vendor } }: Reach, near: readonly Reach[]): Reach[] {
	const byVendor = Map.groupBy(near, (reach) => reach.plan.vendor);
	byVendor.delete(vendor);
	const nearest = [...byVendor.values()].flatMap((group) => group.slice(0, 1));
	const largest = [...nearest].sort(mostFirst).slice(0, OTHERS);
	return [...new Set([...largest, ...near])].slice(0, OTHERS);
}

/** The cheapest plan that holds the week, or what comes closest, and what
 * stands beside it. */
function rankedPicks(result: RankedRecommendation): Plan[] {
	const { fits, cheapestOverBudget, short, reaches, unsized } = result;
	const answer = fits.at(0) ?? cheapestOverBudget ?? short.at(0);
	if (!answer) return cheapestOfVendors(unsized);
	const budget = result.monthlyBudgetUsd ?? Infinity;
	const others = reaches.filter(
		({ plan }) => plan.id !== answer.plan.id && plan.monthlyPriceUsd <= budget,
	);
	const near = byDistance(answer.plan.monthlyPriceUsd, others);
	return [answer, ...beside(answer, near)].map(({ plan }) => plan);
}

/** What there is to pick from. */
type Choice = {
	plans: readonly Plan[];
	/** How each of them does on the week. */
	result: Recommendation;
	/** The ID of the plan the visitor pays for. */
	have: string | null;
};

/** The IDs of what the page compares while the visitor hasn't picked: the plan
 * they pay for always joins. */
function weekPicks({ result, have }: Choice): string[] {
	const picked =
		result.kind === "ranked"
			? rankedPicks(result).map(({ id }) => id)
			: DEFAULT_PLANS;
	return have === null ? [...picked] : [...picked, have];
}

/** The compared plans, in the order of the ones to pick from. */
export function pickedPlans(picks: Picks, choice: Choice): Plan[] {
	const picked = new Set<string>(picks === AUTO ? weekPicks(choice) : picks);
	return choice.plans.filter(({ id }) => picked.has(id));
}

/** The models the charts draw: the week's, unless an old link names others. */
export function drawnFamilies(
	picks: Picks,
	{ models }: Pick<FitInputs, "models">,
): FamilyId[] {
	const drawn = new Set<string>(picks === AUTO ? models : picks);
	return COVERED_FAMILIES.filter((family) => drawn.has(family));
}
