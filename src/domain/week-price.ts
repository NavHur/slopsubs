// Prices a visitor's week at API rates: each model's cost at its Priced effort,
// or what the benchmark lacks for the models without one.

import { Data, Effect } from "effect";
import { isArrayNonEmpty } from "effect/Array";
import { hasCost } from "./cost";
import { REASONING_LEVELS, type ReasoningLevel } from "./enums";
import type { BenchmarkPoint, Effort, FamilyId } from "./model";
import { sumOf } from "./sum";

/** How much the week uses, in one unit or the other, never both. */
export type Usage =
	| { unit: "tasks"; tasksPerWeek: number; effort: Effort }
	| { unit: "apiUsd"; apiUsdPerWeek: number };

/** One family's part of the week: its weight over the weights' sum. */
export type FamilyWeight = { family: FamilyId; weight: number };

/** A family with the fraction of the week it carries, from 0 to 1. */
type FamilyShare = { family: FamilyId; part: number };

/**
 * The models the week runs on: the chosen ones, split by weight, or any one of
 * `families`, whichever each plan serves best.
 */
export type ModelChoice =
	| { kind: "chosen"; weights: readonly FamilyWeight[] }
	| { kind: "any"; families: readonly FamilyId[] };

/** A family with its Priced effort. */
export type PricedFamily = { family: FamilyId; effort: Effort };

/** A family the week can't be priced for, and what the benchmark lacks: any
 * cost per task for it, or only one at the effort asked for. */
export type UnpricedFamily = { family: FamilyId; lacks: "cost" | "effort" };

/** A week with no price: some chosen model, or every flagship, lacks one. */
export type UnpricedWeek = {
	kind: "unpriced";
	families: UnpricedFamily[];
	/** The other families of the week, which do have a price. */
	priced: PricedFamily[];
	/** The efforts that would price the week instead. */
	workingEfforts: ReasoningLevel[];
};

/** One way to run the week: an API-priced need per family. */
export type FamilyDemand = {
	family: FamilyId;
	apiUsdPerWeek: number;
	/** Its Priced effort; null for a week in API dollars. */
	effort: Effort | null;
};
export type Demand = [FamilyDemand, ...FamilyDemand[]];

export class EmptyWorkload extends Data.TaggedError("EmptyWorkload")<{
	message: string;
}> {}

/** The ways to run the week, or why it has no price. */
export type WeekPrice =
	| {
			kind: "priced";
			options: Demand[];
			/** The families that could have run it if they had a price. */
			unpriced: UnpricedFamily[];
	  }
	| UnpricedWeek;

/** The demands' families and Priced efforts; none for a week in API dollars. */
export function pricedFamilies(
	demands: readonly FamilyDemand[],
): PricedFamily[] {
	return demands.flatMap(({ family, effort }) =>
		effort === null ? [] : [{ family, effort }],
	);
}

/** The week's demand per way of running it, or the families left unpriced. */
export const priceWeek = Effect.fnUntraced(function* (
	{ models, usage }: { models: ModelChoice; usage: Usage },
	points: readonly BenchmarkPoint[],
) {
	if (models.kind === "any") return anyDemands(models.families, usage, points);
	return yield* chosenDemands(models.weights, usage, points);
});

/** Each priced family alone carries the whole week. */
function anyDemands(
	families: readonly FamilyId[],
	usage: Usage,
	points: readonly BenchmarkPoint[],
): WeekPrice {
	const options: Demand[] = [];
	const unpriced: UnpricedFamily[] = [];
	for (const family of families) {
		const need = familyDemand({ family, part: 1 }, usage, points);
		if (need) options.push([need]);
		else unpriced.push(unpricedFamily(family, points));
	}
	if (options.length > 0) return { kind: "priced", options, unpriced };
	return unpricedWeek({
		families: unpriced,
		priced: [],
		pricesWeek: (effort) =>
			families.some((f) => priceAt(effort, f, points) !== null),
	});
}

/** A week with no price; `pricesWeek` picks the efforts that would price it. */
function unpricedWeek({
	families,
	priced,
	pricesWeek,
}: Pick<UnpricedWeek, "families" | "priced"> & {
	pricesWeek: (effort: ReasoningLevel) => boolean;
}): UnpricedWeek {
	const workingEfforts = REASONING_LEVELS.filter(pricesWeek);
	return { kind: "unpriced", families, priced, workingEfforts };
}

/** The chosen families split the week by weight; all must be priced. */
const chosenDemands = Effect.fnUntraced(function* (
	weights: readonly FamilyWeight[],
	usage: Usage,
	points: readonly BenchmarkPoint[],
) {
	const total = sumOf(weights, (w) => w.weight);
	const demand: FamilyDemand[] = [];
	const unpriced: UnpricedFamily[] = [];
	for (const { family, weight } of weights) {
		const share: FamilyShare = { family, part: weight / total };
		const need = familyDemand(share, usage, points);
		if (need) demand.push(need);
		else unpriced.push(unpricedFamily(family, points));
	}
	if (unpriced.length > 0)
		return unpricedWeek({
			families: unpriced,
			priced: pricedFamilies(demand),
			pricesWeek: (effort) =>
				weights.every((w) => priceAt(effort, w.family, points) !== null),
		});
	if (!isArrayNonEmpty(demand))
		return yield* new EmptyWorkload({
			message: "Choose at least one model for the week",
		});
	return {
		kind: "priced",
		options: [demand],
		unpriced: [],
	} satisfies WeekPrice;
});

/** What `part` of the week needs of the family, or null without a price. */
function familyDemand(
	{ family, part }: FamilyShare,
	usage: Usage,
	points: readonly BenchmarkPoint[],
): FamilyDemand | null {
	if (usage.unit === "apiUsd")
		return { family, apiUsdPerWeek: usage.apiUsdPerWeek * part, effort: null };
	const price = priceAt(usage.effort, family, points);
	return (
		price && {
			family,
			apiUsdPerWeek: price.costPerTaskUsd * usage.tasksPerWeek * part,
			effort: price.effort,
		}
	);
}

/**
 * The family's cost per task when asked for `asked`, with its Priced effort. A
 * model with no named efforts runs its one setting whatever is asked for.
 */
function priceAt(
	asked: Effort,
	family: FamilyId,
	points: readonly BenchmarkPoint[],
): { effort: Effort; costPerTaskUsd: number } | null {
	const own = points.filter((p) => p.family === family);
	const match = own.every((p) => p.effort === "default")
		? own.at(0)
		: own.find((p) => p.effort === asked);
	return match && hasCost(match)
		? { effort: match.effort, costPerTaskUsd: match.costPerTaskUsd }
		: null;
}

function unpricedFamily(
	family: FamilyId,
	points: readonly BenchmarkPoint[],
): UnpricedFamily {
	const somePriced = points.some((p) => p.family === family && hasCost(p));
	return { family, lacks: somePriced ? "effort" : "cost" };
}
