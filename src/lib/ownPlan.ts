import { Effect } from "effect";
import type { BenchmarkPoint, Plan } from "#/domain/model";
import {
	type PlanFit,
	type PlanGap,
	type PlanShort,
	type RankedRecommendation as Ranked,
	recommendPlans,
	type Workload,
} from "#/domain/recommend";
import type { PlanValue } from "#/domain/value";
import { familyName } from "./families";
import { formatCost } from "./format";

/** What to do about a plan already paid for, and why. */
export type OwnPlanAdvice = {
	/** Null when the data can't tell. */
	call: "Keep it." | "Switch." | null;
	reason: string;
};

/** The way to cover the week that costs least, and what it costs. */
type Cheapest = { name: string; covers: string; usd: number };

function cheapestOf({
	apiCheaper,
	apiUsdPerMonth,
	fits,
	cheapestOverBudget,
}: Ranked): Cheapest | null {
	if (apiCheaper)
		return { name: "Paying per token", covers: "covers", usd: apiUsdPerMonth };
	const fit = fits.at(0) ?? cheapestOverBudget;
	return (
		fit && {
			name: fit.plan.label,
			covers: "holds",
			usd: fit.plan.monthlyPriceUsd,
		}
	);
}

/** "$79.01 a month less", beside what the plan costs. */
function besidePrice({ usd }: Cheapest, { monthlyPriceUsd }: Plan): string {
	const more = usd - monthlyPriceUsd;
	if (Math.abs(more) < 0.005) return "at the same price";
	return `for ${formatCost(Math.abs(more))} a month ${more > 0 ? "more" : "less"}`;
}

/** The week fits: the plan stays unless something cheaper covers it too. */
function whileItHolds({ plan }: PlanFit, result: Ranked): OwnPlanAdvice {
	const cheapest = cheapestOf(result);
	if (!cheapest || cheapest.usd >= plan.monthlyPriceUsd)
		return { call: "Keep it.", reason: "Nothing cheaper holds your week." };
	return {
		call: "Switch.",
		reason: `${cheapest.name} ${cheapest.covers} your week too, ${besidePrice(cheapest, plan)}.`,
	};
}

/** The week is too large for the plan. */
function onceItRunsOut(own: PlanShort, result: Ranked): OwnPlanAdvice {
	const cheapest = cheapestOf(result);
	if (cheapest)
		return {
			call: "Switch.",
			reason: `${cheapest.name} ${cheapest.covers} your week, ${besidePrice(cheapest, own.plan)}.`,
		};
	const [furthest] = result.short;
	return !furthest || own.weeks >= furthest.weeks
		? {
				call: "Keep it.",
				reason: "No plan holds this week, and yours comes closest.",
			}
		: {
				call: null,
				reason: `No plan holds this week. ${furthest.plan.label} comes closest.`,
			};
}

/** The plan lacks a model, or doesn't run it at the week's effort. */
function whatItLacks(
	{ plan, family, gap }: PlanGap,
	any: boolean,
	result: Ranked,
): OwnPlanAdvice {
	const model = any ? "a flagship model" : familyName(family);
	const lacks = `It doesn't run ${model}${gap === "effort" ? " at this effort" : ""}`;
	const cheapest = cheapestOf(result);
	if (!cheapest) return { call: null, reason: `${lacks}.` };
	return {
		call: "Switch.",
		reason: `${lacks}. ${cheapest.name} ${cheapest.covers} your week, ${besidePrice(cheapest, plan)}.`,
	};
}

/** Whether to keep the plan already paid for, against the week's answer. */
export function ownPlanAdvice({
	own,
	points,
	workload,
	result,
}: {
	own: PlanValue;
	points: readonly BenchmarkPoint[];
	workload: Workload;
	/** The recommendation for the same week. */
	result: Ranked;
}): OwnPlanAdvice {
	// Weighed alone, so that no budget sets it aside.
	const alone = Effect.runSync(
		recommendPlans({
			plans: [own],
			points,
			workload: { ...workload, monthlyBudgetUsd: null },
		}),
	);
	const [fit, short, gap] =
		alone.kind === "ranked"
			? [alone.fits.at(0), alone.short.at(0), alone.gaps.at(0)]
			: [];
	if (fit) return whileItHolds(fit, result);
	if (short) return onceItRunsOut(short, result);
	if (gap) return whatItLacks(gap, workload.models.kind === "any", result);
	return {
		call: null,
		reason:
			"Its weekly cap isn't known yet, so we can't say whether it holds your week.",
	};
}
