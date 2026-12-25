import { Data, Effect } from "effect";
import { isArrayNonEmpty } from "effect/Array";
import type { BenchmarkPoint, Effort, FamilyId, Plan } from "./model";
import { breakEvenScale, payOffRanges } from "./pay-off";
import { type FamilyNeed, planFit, type PlanFitOutcome } from "./planFit";
import { sumOf } from "./sum";
import { type PlanValue, WEEKS_PER_MONTH, type WeeklyAllowance } from "./value";

/** How much the week uses, in one unit or the other, never both. */
export type Usage =
	| { unit: "tasks"; tasksPerWeek: number; effort: Effort }
	| { unit: "apiUsd"; apiUsdPerWeek: number };

/** One family's part of the week: its weight over the weights' sum. */
export type FamilyWeight = { family: FamilyId; weight: number };

/**
 * The models the week runs on: the chosen ones, split by weight, or any one of
 * `families`, whichever each plan serves best.
 */
export type ModelChoice =
	| { kind: "chosen"; weights: readonly FamilyWeight[] }
	| { kind: "any"; families: readonly FamilyId[] };

export type Workload = {
	models: ModelChoice;
	usage: Usage;
	/** Plans priced above it are set aside; null for no budget. */
	monthlyBudgetUsd: number | null;
};

/** How the least certain of a plan's caps for the week is known. */
export type CapBasis = WeeklyAllowance["basis"];

/** What a plan's verdict was reached with: the families it ran and their caps. */
type Basis = { plan: Plan; families: FamilyId[]; basis: CapBasis };

export type PlanFit = Basis & Extract<PlanFitOutcome, { kind: "fits" }>;
export type PlanShort = Basis & Extract<PlanFitOutcome, { kind: "short" }>;

/** A chosen family the plan doesn't include, or doesn't serve at the effort. */
export type PlanGap = { plan: Plan; family: FamilyId; gap: "model" | "effort" };

export type Recommendation =
	/** The benchmark has no cost per task for these families at the effort. */
	| { kind: "unpriced"; families: FamilyId[] }
	| {
			kind: "ranked";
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
			/** Cheapest first. */
			fits: PlanFit[];
			/** The budget plans were held to, or null for none. */
			monthlyBudgetUsd: number | null;
			/**
			 * The cheapest plan above `monthlyBudgetUsd` that still fits; null with
			 * no budget or when none fits.
			 */
			cheapestOverBudget: PlanFit | null;
			/** Closest to covering the week first. */
			short: PlanShort[];
			/** Plans with no known cap for a chosen family. */
			unsized: Plan[];
			gaps: PlanGap[];
			overBudget: Plan[];
	  };

export type RankedRecommendation = Extract<Recommendation, { kind: "ranked" }>;

/** One way to run the week: an API-priced need per family. */
type FamilyDemand = { family: FamilyId; apiUsdPerWeek: number };
type Demand = [FamilyDemand, ...FamilyDemand[]];

export class EmptyWorkload extends Data.TaggedError("EmptyWorkload")<{
	message: string;
}> {}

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
	const priced = yield* demands(workload, points);
	if (priced.kind === "unpriced") return priced;
	const effort = workload.usage.unit === "tasks" ? workload.usage.effort : null;
	return rankPlans(plans, { options: priced.options, effort }, workload);
});

/** The ways to run the week, at the effort it is costed at. */
type Week = { options: Demand[]; effort: Effort | null };

function rankPlans(
	plans: readonly PlanValue[],
	week: Week,
	{ monthlyBudgetUsd }: Workload,
): RankedRecommendation {
	const budget = monthlyBudgetUsd ?? Infinity;
	const inBudget = plans.filter((p) => p.plan.monthlyPriceUsd <= budget);
	const overBudget = plans.filter((p) => p.plan.monthlyPriceUsd > budget);
	const verdicts = verdictsOf(inBudget, week);
	const fits = cheapestFirst(verdicts);
	const overBudgetFits = cheapestFirst(verdictsOf(overBudget, week));
	// Plans above the budget are dearer than any within it, so this is the
	// cheapest plan that fits at all.
	const cheapestFit = fits.at(0) ?? overBudgetFits.at(0);
	return {
		kind: "ranked",
		...againstApi(week, { inBudget, fits, cheapestFit }),
		fits,
		monthlyBudgetUsd,
		cheapestOverBudget: overBudgetFits.at(0) ?? null,
		...setAside(verdicts),
		overBudget: overBudget.map((p) => p.plan),
	} satisfies Recommendation;
}

function verdictsOf(values: readonly PlanValue[], { options, effort }: Week) {
	return values.map((p) => bestVerdict(p, options, effort, 1));
}

/** How paying per token compares with the plans, over a month. */
function againstApi(
	{ options, effort }: Week,
	{
		inBudget,
		fits,
		cheapestFit,
	}: {
		inBudget: readonly PlanValue[];
		fits: readonly PlanFit[];
		cheapestFit: PlanFit | undefined;
	},
) {
	const apiUsdPerMonth =
		Math.min(...options.map(weeklyTotal)) * WEEKS_PER_MONTH;
	const apiCheaper =
		cheapestFit !== undefined &&
		apiUsdPerMonth < cheapestFit.plan.monthlyPriceUsd;
	function fitsAt(p: PlanValue, scale: number) {
		return bestVerdict(p, options, effort, scale).kind === "fits";
	}
	const ranges =
		fits.length > 0 ? payOffRanges(inBudget, fitsAt, apiUsdPerMonth) : [];
	return {
		apiUsdPerMonth,
		apiCheaper,
		breakEvenScale: breakEvenScale({ ranges, apiCheaper }),
	};
}

/** The plans within budget that don't cover the week, by why. */
function setAside(verdicts: readonly Verdict[]) {
	const short = verdicts.filter((v) => v.kind === "short");
	short.sort((a, b) => b.coverage - a.coverage);
	return {
		short,
		unsized: verdicts.filter((v) => v.kind === "unsized").map((v) => v.plan),
		gaps: verdicts
			.filter((v) => v.kind === "gap")
			.map(({ plan, family, gap }) => ({ plan, family, gap })),
	};
}

function cheapestFirst(verdicts: readonly Verdict[]): PlanFit[] {
	const fits = verdicts.filter((v) => v.kind === "fits");
	fits.sort((a, b) => a.plan.monthlyPriceUsd - b.plan.monthlyPriceUsd);
	return fits;
}

function weeklyTotal(demand: Demand): number {
	return sumOf(demand, (d) => d.apiUsdPerWeek);
}

type Priced =
	| { kind: "priced"; options: Demand[] }
	| { kind: "unpriced"; families: FamilyId[] };

/** The week's demand per way of running it, or the families left unpriced. */
const demands = Effect.fnUntraced(function* (
	{ models, usage }: Workload,
	points: readonly BenchmarkPoint[],
) {
	function weekly(family: FamilyId, part: number) {
		const price = apiUsdPerUnit(usage, family, points);
		return price === null
			? null
			: { family, apiUsdPerWeek: price * amount(usage) * part };
	}
	return models.kind === "any"
		? anyDemands(models.families, weekly)
		: yield* chosenDemands(models.weights, weekly);
});

type WeeklyNeed = (family: FamilyId, part: number) => Demand[number] | null;

/** Each priced family alone carries the whole week. */
function anyDemands(families: readonly FamilyId[], weekly: WeeklyNeed): Priced {
	const options = families.flatMap((family): Demand[] => {
		const need = weekly(family, 1);
		return need ? [[need]] : [];
	});
	return options.length > 0
		? { kind: "priced", options }
		: { kind: "unpriced", families: [...families] };
}

/** The chosen families split the week by weight; all must be priced. */
const chosenDemands = Effect.fnUntraced(function* (
	weights: readonly FamilyWeight[],
	weekly: WeeklyNeed,
) {
	const total = sumOf(weights, (w) => w.weight);
	const demand: FamilyDemand[] = [];
	const unpriced: FamilyId[] = [];
	for (const { family, weight } of weights) {
		const need = weekly(family, weight / total);
		if (need) demand.push(need);
		else unpriced.push(family);
	}
	if (unpriced.length > 0)
		return { kind: "unpriced", families: unpriced } satisfies Priced;
	if (!isArrayNonEmpty(demand))
		return yield* new EmptyWorkload({
			message: "Choose at least one model for the week",
		});
	return { kind: "priced", options: [demand] } satisfies Priced;
});

function amount(usage: Usage): number {
	return usage.unit === "tasks" ? usage.tasksPerWeek : usage.apiUsdPerWeek;
}

/** Whether the benchmark has the family only at its unnamed default effort. */
export function isDefaultOnly(
	family: FamilyId,
	points: readonly BenchmarkPoint[],
): boolean {
	const own = points.filter((p) => p.family === family);
	return own.length > 0 && own.every((p) => p.effort === "default");
}

/**
 * API-priced dollars per unit of usage: per task at the effort, or 1. A model
 * with no named efforts runs its one setting whatever effort is asked for.
 */
function apiUsdPerUnit(
	usage: Usage,
	family: FamilyId,
	points: readonly BenchmarkPoint[],
): number | null {
	if (usage.unit === "apiUsd") return 1;
	const efforts = points.filter((p) => p.family === family);
	const match = isDefaultOnly(family, points)
		? efforts.at(0)
		: efforts.find((p) => p.effort === usage.effort);
	return match?.costPerTaskUsd ?? null;
}

/** The plan's verdict on the way of running the week it serves best. */
function bestVerdict(
	value: PlanValue,
	options: readonly Demand[],
	effort: Effort | null,
	scale: number,
): Verdict {
	const [first, ...rest] = options.map((demand) =>
		verdictFor(value, demand, effort, scale),
	);
	let best = first;
	for (const next of rest)
		if (verdictRank(next) < verdictRank(best)) best = next;
	return best;
}

/** Lower is better: any fit beats any shortfall, which beats an unknown. */
function verdictRank(verdict: Verdict): number {
	switch (verdict.kind) {
		case "fits":
			return verdict.capUse;
		case "short":
			return 2 - verdict.coverage;
		case "unsized":
			return 3;
		case "gap":
			return 4;
		default:
			return verdict satisfies never;
	}
}

const BASIS_CERTAINTY: readonly CapBasis[] = [
	"estimated",
	"published",
	"measured",
];

function verdictFor(
	value: PlanValue,
	demand: Demand,
	effort: Effort | null,
	scale: number,
): Verdict {
	const { plan } = value;
	const gap = demand.map((d) => gapIn(value, d.family, effort)).find(Boolean);
	if (gap) return { kind: "gap", ...gap };
	const needs = demand.flatMap(({ family, apiUsdPerWeek }) => {
		const allowance = value.families.get(family)?.allowance;
		return allowance
			? [{ family, apiUsdPerWeek: apiUsdPerWeek * scale, allowance }]
			: [];
	});
	if (needs.length < demand.length || !isArrayNonEmpty(needs))
		return { kind: "unsized", plan };
	return {
		plan,
		families: demand.map((d) => d.family),
		basis: leastCertainBasis(needs),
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

function gapIn(
	{ plan, serves }: PlanValue,
	family: FamilyId,
	effort: Effort | null,
): PlanGap | null {
	if (!plan.families.includes(family)) return { plan, family, gap: "model" };
	const unservedEffort = effort !== null && !serves(family, effort);
	return unservedEffort ? { plan, family, gap: "effort" } : null;
}
