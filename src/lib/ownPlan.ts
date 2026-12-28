import { Effect } from "effect";
import type { BenchmarkPoint, Plan } from "#/domain/model";
import {
	type PlanFit,
	type PlanGap,
	type PlanShort,
	type RankedRecommendation as Ranked,
	recommendPlans,
} from "#/domain/recommend";
import type { PlanValue } from "#/domain/value";
import { type FitInputs, fitWorkload } from "./fit";
import { formatBudget, formatPrice } from "./format";
import { lackedModels, uncostedModels } from "./questionCopy";
import { cheaperUnsized, onBudget, sizedOnly } from "./weekCopy";

/** What to do about a plan already paid for, and why. */
export type OwnPlanAdvice = {
	/** Null when the data can't tell. */
	call: "Keep it." | "Switch." | null;
	reason: string;
};

/** How far one amount is above another, in cents. Prices are whole cents, so
 * rounding away the float noise keeps 5 and 4.99 a cent apart. */
function centsAbove(usd: number, other: number): number {
	return Number(((usd - other) * 100).toFixed(6));
}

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
	const cents = centsAbove(usd, monthlyPriceUsd);
	if (Math.abs(cents) < 1) return "at the same price";
	return `for ${formatPrice(Math.abs(cents) / 100)} a month ${cents > 0 ? "more" : "less"}`;
}

/** The week fits: the plan stays unless something cheaper covers it too. */
function whileItHolds({ plan }: PlanFit, result: Ranked): OwnPlanAdvice {
	const cheapest = cheapestOf(result);
	if (!cheapest || cheapest.usd >= plan.monthlyPriceUsd)
		return {
			call: "Keep it.",
			reason: `Nothing cheaper ${sizedOnly(cheaperUnsized(result, plan), "that we can size ")}holds your week.`,
		};
	if (centsAbove(plan.monthlyPriceUsd, cheapest.usd) < 1)
		return {
			call: "Keep it.",
			reason: `${cheapest.name} would save you less than a cent a month.`,
		};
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
	return whenNothingHolds(own, result);
}

/** Every plan is too small: it stays if none on the same budget holds more. */
function whenNothingHolds(own: PlanShort, result: Ranked): OwnPlanAdvice {
	const { short, monthlyBudgetUsd: budget } = result;
	const none = `No plan ${sizedOnly(result.unsizedAtAnyPrice, "we can size ")}holds this week`;
	if (budget !== null && own.plan.monthlyPriceUsd > budget)
		return {
			call: null,
			reason: `${none}, and yours is over your ${formatBudget(budget)} budget.`,
		};
	const [furthest] = short;
	return !furthest || own.weeks >= furthest.weeks
		? {
				call: "Keep it.",
				reason: `${none}, and yours comes closest${onBudget(result)}.`,
			}
		: {
				call: null,
				reason: `${none}. ${furthest.plan.label} comes closest${onBudget(result)}.`,
			};
}

const CANT_SAY = "so we can't say whether it holds your week.";

/** The plan lacks a model, doesn't run it at the week's effort, or runs one
 * that nobody has a cost for. */
function whatItLacks(
	own: PlanGap,
	inputs: FitInputs,
	result: Ranked,
): OwnPlanAdvice {
	if (own.gap === "cost")
		return {
			call: null,
			reason: `${uncostedModels(own, result)}, ${CANT_SAY}`,
		};
	const lacks = `It doesn't run ${lackedModels(own, result, inputs)}`;
	const cheapest = cheapestOf(result);
	if (!cheapest) return { call: null, reason: `${lacks}.` };
	return {
		call: "Switch.",
		reason: `${lacks}. ${cheapest.name} ${cheapest.covers} your week, ${besidePrice(cheapest, own.plan)}.`,
	};
}

/** Whether to keep the plan already paid for, against the week's answer. */
export function ownPlanAdvice({
	own,
	points,
	inputs,
	result,
}: {
	own: PlanValue;
	points: readonly BenchmarkPoint[];
	inputs: FitInputs;
	/** The recommendation for the same week. */
	result: Ranked;
}): OwnPlanAdvice {
	// Weighed alone, so that no budget sets it aside.
	const alone = Effect.runSync(
		recommendPlans({
			plans: [own],
			points,
			workload: fitWorkload({ ...inputs, budget: null }),
		}),
	);
	const [fit, short, gap] =
		alone.kind === "ranked"
			? [alone.fits.at(0), alone.short.at(0), alone.gaps.at(0)]
			: [];
	if (fit) return whileItHolds(fit, result);
	if (short) return onceItRunsOut(short, result);
	if (gap) return whatItLacks(gap, inputs, result);
	return { call: null, reason: `Its weekly cap isn't known yet, ${CANT_SAY}` };
}
