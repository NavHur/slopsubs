import { Effect } from "effect";
import { isArrayNonEmpty } from "effect/Array";
import type { BenchmarkPoint, FamilyId, Plan } from "./model";
import {
	breakEvenScale,
	byPrice,
	payOffRanges,
	type PlanReach,
} from "./pay-off";
import {
	type FamilyNeed,
	planFit,
	type PlanFitOutcome,
	weeksCovered,
} from "./planFit";
import { sumOf } from "./sum";
import { type PlanValue, WEEKS_PER_MONTH, type WeeklyAllowance } from "./value";
import {
	type Demand,
	type FamilyDemand,
	type ModelChoice,
	type PricedFamily,
	pricedFamilies,
	priceWeek,
	type UnpricedFamily,
	type UnpricedWeek,
	type Usage,
	type WeekPrice,
} from "./week-price";

export type Workload = {
	models: ModelChoice;
	usage: Usage;
	/** Plans priced above it are set aside; null for no budget. */
	monthlyBudgetUsd: number | null;
};

/** How the least certain of a plan's caps for the week is known. */
export type CapBasis = WeeklyAllowance["basis"];

/** What a plan's verdict was reached with: the families it ran, their caps,
 * and how many weeks like this one those caps cover. */
type Basis = PlanReach & { families: FamilyId[]; basis: CapBasis };

export type PlanFit = Basis & Extract<PlanFitOutcome, { kind: "fits" }>;
type RunsOut = Basis & Extract<PlanFitOutcome, { kind: "short" }>;
export type PlanShort = RunsOut & {
	/** What paying per token for the week from there on costs, over a month. */
	restUsdPerMonth: number;
};

/** Why a plan can't be weighed on the week: a chosen family that it doesn't
 * include, that it doesn't serve at the effort, or that has no price. */
export type PlanGap = {
	plan: Plan;
	family: FamilyId;
	gap: "model" | "effort" | "cost";
};

export type Recommendation =
	| UnpricedWeek
	| {
			kind: "ranked";
			/** The families the week was priced for; none for one in API dollars. */
			priced: PricedFamily[];
			/** The families that could have run it if they had a price. */
			unpriced: UnpricedFamily[];
			/** The week at API prices, over a month: the per-token baseline. */
			apiUsdPerMonth: number;
			/**
			 * Whether paying per token costs less than the cheapest plan that fits,
			 * over the budget or not.
			 */
			apiCheaper: boolean;
			/**
			 * The multiple of this week's usage where the side now cheaper changes:
			 * the next above 1 where a plan starts to pay off, or the one below where
			 * paying per token wins. Null when no plan fits or no such multiple exists.
			 */
			breakEvenScale: number | null;
			/** Whether some plan saves only on a week smaller than this one. */
			paysOffBelow: boolean;
			/** Cheapest first; at one price, the one with more to spare leads. */
			fits: PlanFit[];
			/** The budget plans were held to, or null for none. */
			monthlyBudgetUsd: number | null;
			/**
			 * The cheapest plan above `monthlyBudgetUsd` that still fits; null with
			 * no budget or when none fits.
			 */
			cheapestOverBudget: PlanFit | null;
			/** The one that lasts longest first. */
			short: PlanShort[];
			/** Every plan with a known cap for the week, whatever the budget. */
			reaches: (Basis & PlanFitOutcome)[];
			/** Plans with no known cap for a chosen family. */
			unsized: Plan[];
			/** The same, whatever the budget. */
			unsizedAtAnyPrice: Plan[];
			gaps: PlanGap[];
			/** The same, whatever the budget. */
			gapsAtAnyPrice: PlanGap[];
			overBudget: Plan[];
	  };

export type RankedRecommendation = Extract<Recommendation, { kind: "ranked" }>;

type Verdict =
	| (Basis & PlanFitOutcome)
	| { kind: "unsized"; plan: Plan }
	| ({ kind: "gap" } & PlanGap);

/**
 * The plans that cover a visitor's week, cheapest first, beside what the week
 * costs at API prices, and why each other plan can't be recommended.
 */
export const recommendPlans = Effect.fnUntraced(function* ({
	plans,
	points,
	workload,
}: {
	plans: readonly PlanValue[];
	points: readonly BenchmarkPoint[];
	workload: Workload;
}) {
	const priced = yield* priceWeek(workload, points);
	if (priced.kind === "unpriced") return priced;
	return rankPlans(plans, priced, workload);
});

/** The ways to run a week that has a price. */
type PricedWeek = Extract<WeekPrice, { kind: "priced" }>;

function rankPlans(
	plans: readonly PlanValue[],
	week: PricedWeek,
	{ monthlyBudgetUsd }: Workload,
): RankedRecommendation {
	const budget = monthlyBudgetUsd ?? Infinity;
	const inBudget = plans.filter((p) => p.plan.monthlyPriceUsd <= budget);
	const overBudget = plans.filter((p) => p.plan.monthlyPriceUsd > budget);
	const verdicts = verdictsOf(inBudget, week);
	const fits = fitsByPrice(verdicts);
	const overVerdicts = verdictsOf(overBudget, week);
	const allVerdicts = [...verdicts, ...overVerdicts];
	const overBudgetFits = fitsByPrice(overVerdicts);
	const apiUsdPerMonth =
		Math.min(...week.options.map(weeklyTotal)) * WEEKS_PER_MONTH;
	return {
		kind: "ranked",
		priced: pricedFamilies(week.options.flat()),
		unpriced: week.unpriced,
		apiUsdPerMonth,
		...againstApi(apiUsdPerMonth, {
			verdicts,
			fits,
			// Plans above the budget are dearer than any within it, so this is the
			// cheapest plan that fits at all.
			cheapestFit: fits.at(0) ?? overBudgetFits.at(0),
		}),
		fits,
		monthlyBudgetUsd,
		cheapestOverBudget: overBudgetFits.at(0) ?? null,
		...setAside(verdicts, apiUsdPerMonth),
		reaches: allVerdicts.filter(isSized),
		unsizedAtAnyPrice: unsizedIn(allVerdicts),
		gapsAtAnyPrice: gapsIn(allVerdicts),
		overBudget: overBudget.map((p) => p.plan),
	} satisfies Recommendation;
}

/** Whether the plan's caps for the week are known, so it can be compared. */
function isSized(verdict: Verdict): verdict is Basis & PlanFitOutcome {
	return verdict.kind === "fits" || verdict.kind === "short";
}

function verdictsOf(values: readonly PlanValue[], week: PricedWeek) {
	return values.map((p) => bestVerdict(p, week));
}

/** How paying per token compares with the plans, over a month. */
function againstApi(
	apiUsdPerMonth: number,
	{
		verdicts,
		fits,
		cheapestFit,
	}: {
		/** The plans within budget. */
		verdicts: readonly Verdict[];
		fits: readonly PlanFit[];
		cheapestFit: PlanFit | undefined;
	},
) {
	const apiCheaper =
		cheapestFit !== undefined &&
		apiUsdPerMonth < cheapestFit.plan.monthlyPriceUsd;
	const ranges =
		fits.length > 0
			? payOffRanges(verdicts.filter(isSized), apiUsdPerMonth)
			: [];
	return {
		apiCheaper,
		breakEvenScale: breakEvenScale({ ranges, apiCheaper }),
		paysOffBelow: ranges.some((range) => range.to < 1),
	};
}

/** The plans within budget that don't cover the week, by why. */
function setAside(verdicts: readonly Verdict[], apiUsdPerMonth: number) {
	const runOut = verdicts.filter((v) => v.kind === "short");
	runOut.sort((a, b) => b.weeks - a.weeks);
	return {
		short: runOut.map((verdict) => withRest(verdict, apiUsdPerMonth)),
		unsized: unsizedIn(verdicts),
		gaps: gapsIn(verdicts),
	};
}

function unsizedIn(verdicts: readonly Verdict[]): Plan[] {
	return verdicts.filter((v) => v.kind === "unsized").map((v) => v.plan);
}

function gapsIn(verdicts: readonly Verdict[]): PlanGap[] {
	return verdicts
		.filter((v) => v.kind === "gap")
		.map(({ plan, family, gap }) => ({ plan, family, gap }));
}

/** The plan's verdict with the cost of the days it leaves uncovered. */
export function withRest(verdict: RunsOut, apiUsdPerMonth: number): PlanShort {
	const uncovered = Math.max(0, 1 - verdict.weeks);
	return { ...verdict, restUsdPerMonth: uncovered * apiUsdPerMonth };
}

function fitsByPrice(verdicts: readonly Verdict[]): PlanFit[] {
	const fits = verdicts.filter((v) => v.kind === "fits");
	fits.sort(byPrice);
	return fits;
}

function weeklyTotal(demand: Demand): number {
	return sumOf(demand, (d) => d.apiUsdPerWeek);
}

/** The plan's verdict on the way of running the week it covers most of. */
function bestVerdict(
	value: PlanValue,
	{ options, unpriced }: PricedWeek,
): Verdict {
	const [first, ...rest] = options.map((demand) => verdictFor(value, demand));
	let best = first;
	for (const next of rest)
		if (verdictRank(next) > verdictRank(best)) best = next;
	return best.kind === "gap" ? (costGap(value, unpriced) ?? best) : best;
}

/** That a plan which can't run the week on a family with a price may do so on
 * one without. */
function costGap(
	{ plan }: PlanValue,
	unpriced: readonly UnpricedFamily[],
): Verdict | null {
	const runs = new Set(plan.families);
	const own = unpriced.find(({ family }) => runs.has(family));
	return own ? { kind: "gap", plan, family: own.family, gap: "cost" } : null;
}

/** The weeks covered, then an unknown cap, then a gap: an effort the plan
 * doesn't serve is nearer to covering the week than a model it lacks. */
function verdictRank(verdict: Verdict): number {
	switch (verdict.kind) {
		case "fits":
		case "short":
			return verdict.weeks;
		case "unsized":
			return -1;
		case "gap":
			return verdict.gap === "model" ? -3 : -2;
		default:
			return verdict satisfies never;
	}
}

const BASIS_CERTAINTY: readonly CapBasis[] = [
	"estimated",
	"published",
	"measured",
];

function verdictFor(value: PlanValue, demand: Demand): Verdict {
	const { plan } = value;
	const gap = gapFor(value, demand);
	if (gap) return { kind: "gap", ...gap };
	const needs = demand.flatMap(({ family, apiUsdPerWeek }) => {
		const allowance = value.families.get(family)?.allowance;
		return allowance ? [{ family, apiUsdPerWeek, allowance }] : [];
	});
	if (needs.length < demand.length || !isArrayNonEmpty(needs))
		return { kind: "unsized", plan };
	return {
		plan,
		families: demand.map((d) => d.family),
		basis: leastCertainBasis(needs),
		weeks: weeksCovered(plan, needs),
		...planFit(plan, needs),
	};
}

function leastCertainBasis([first, ...rest]: [
	FamilyNeed,
	...FamilyNeed[],
]): CapBasis {
	let least = first.allowance.basis;
	for (const { allowance } of rest)
		if (
			BASIS_CERTAINTY.indexOf(allowance.basis) < BASIS_CERTAINTY.indexOf(least)
		)
			least = allowance.basis;
	return least;
}

/** Why the plan can't run the week, if it can't: a model it lacks, before one
 * it only serves at other efforts. */
function gapFor(value: PlanValue, demand: Demand): PlanGap | undefined {
	const gaps = demand.flatMap((need) => gapIn(value, need) ?? []);
	return gaps.find(({ gap }) => gap === "model") ?? gaps.at(0);
}

function gapIn(
	{ plan, serves }: PlanValue,
	{ family, effort }: FamilyDemand,
): PlanGap | null {
	if (!plan.families.includes(family)) return { plan, family, gap: "model" };
	const unservedEffort = effort !== null && !serves(family, effort);
	return unservedEffort ? { plan, family, gap: "effort" } : null;
}
