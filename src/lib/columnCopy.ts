// What a column of the lineup says under its box: how the plan does on the
// week, how much work it holds, and what that work costs on it.

import type { FamilyId, Plan } from "#/domain/model";
import { offerIdentity } from "#/domain/offer-identity";
import { weeksCovered } from "#/domain/planFit";
import type {
	PlanGap,
	RankedRecommendation as Ranked,
	Recommendation,
} from "#/domain/recommend";
import {
	type PlanValue,
	usagePromotionsOn,
	WEEKS_PER_MONTH,
} from "#/domain/value";
import { familyName } from "./families";
import { type FitInputs, runsOnAny } from "./fit";
import { formatCost, formatCount, formatShortDay } from "./format";
import { type Column, isUnweighed } from "./lineup";
import { lackedModels, modelsPhrase, uncostedModels } from "./questionCopy";
import { aboutIf, type PlanVerdict, weekEnd } from "./verdictCopy";

/** One line, with the figure that it gives set apart. */
export type Fact = { before: string; figure: string; after: string };

const EITHER = new Intl.ListFormat("en-US", { type: "disjunction" });
/** The most models one line names before it counts them. */
const MAX_NAMED = 3;
/** The most sizes a column lists: one plan holds more of one model than of
 * another. */
const MAX_SIZES = 3;

function capitalized(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

/** How the plan does on the week: "About 63% to spare". Null for a week that
 * has no price, which the page says once for them all. */
export function columnVerdict(
	column: Column,
	result: Recommendation,
	inputs: FitInputs,
): string | null {
	switch (column.kind) {
		case "sized":
			return capitalized(weekEnd(column.verdict));
		case "unsized":
			return "Nobody knows how much it holds";
		case "gap":
			return result.kind === "ranked"
				? gapVerdict(column.gap, result, inputs)
				: null;
		case "unpriced":
			return null;
		default:
			return column satisfies never;
	}
}

function gapVerdict(gap: PlanGap, result: Ranked, inputs: FitInputs): string {
	return gap.gap === "cost"
		? uncostedModels(gap, result)
		: `Doesn't run ${lackedModels(gap, result, inputs)}`;
}

/** What a plan holds of one model in a week, as a column prints it. */
type Held = { family: FamilyId; usd: number; figure: string };

function heldOf(
	{ plan, families }: PlanValue,
	models: readonly FamilyId[],
): Held[] {
	const held = models.flatMap((family) => {
		const allowance = families.get(family)?.allowance;
		if (!allowance) return [];
		const needs = [{ family, apiUsdPerWeek: 1, allowance }];
		const usd = weeksCovered(plan, needs);
		const figure = `${aboutIf(allowance.basis)}${formatCost(usd)}`;
		return [{ family, usd, figure }];
	});
	return [...held].sort((a, b) => b.usd - a.usd);
}

function ofModels(held: readonly Held[]): string {
	return held.length > MAX_NAMED
		? `of ${held.length} of your models`
		: `of ${EITHER.format(held.map(({ family }) => familyName(family)))}`;
}

/** The dollars of work a plan holds a week, a line for each size: a model that
 * costs more of the limit gets fewer dollars of it. */
function dollarsHeld(value: PlanValue, models: readonly FamilyId[]): Fact[] {
	const held = heldOf(value, models);
	const [largest, ...smaller] = Map.groupBy(
		held,
		({ figure }) => figure,
	).values();
	if (!largest) return [];
	const listed = smaller.slice(0, MAX_SIZES - 1);
	const others = smaller.slice(MAX_SIZES - 1).flat().length;
	return [
		{
			before: "Holds ",
			figure: largest[0].figure,
			after: ` ${ofModels(largest)} a week`,
		},
		...listed.map((group) => ({
			before: "or ",
			figure: group[0].figure,
			after: ` ${ofModels(group)}`,
		})),
		...(others > 0
			? [{ before: `or less of ${others} others`, figure: "", after: "" }]
			: []),
	];
}

/** The work a plan holds a week when it is counted as the week is: in tasks,
 * or as dollars of a mix of models. */
function weekHeld(
	{ basis, weeks, families }: PlanVerdict,
	inputs: FitInputs,
): Fact {
	const held = weeks * inputs.amount;
	const about = aboutIf(basis);
	const figure =
		inputs.unit === "apiUsd"
			? `${about}${formatCost(held)}`
			: `${about}${formatCount(held)} tasks`;
	const on = runsOnAny(inputs) ? ` on ${familyName(families[0])}` : "";
	return {
		before: "Holds ",
		figure,
		after: inputs.split ? " of this mix a week" : ` a week${on}`,
	};
}

/** What work costs on the plan by the month's price, once all of it is used. */
function rate(
	{ plan, basis, weeks }: PlanVerdict,
	{ unit, amount }: FitInputs,
): Fact {
	const perMonth = weeks * amount * WEEKS_PER_MONTH;
	const [units, each] =
		unit === "apiUsd" ? [perMonth / 100, "$100 of work"] : [perMonth, "task"];
	const cost = formatCost(plan.monthlyPriceUsd / units);
	return {
		before: "",
		figure: capitalized(`${aboutIf(basis)}${cost}`),
		after: ` for each ${each} if you fill it`,
	};
}

/** That each promotion makes the plan larger than usual, and until when. It
 * names the models it is on where it isn't on all of those shown. */
function boosts(plan: Plan, families: readonly FamilyId[]): Fact[] {
	return usagePromotionsOn(plan, families).map((promotion) => {
		const offer = offerIdentity(promotion);
		const on = families.filter((family) =>
			usagePromotionsOn(plan, [family]).some(
				(each) => offerIdentity(each) === offer,
			),
		);
		const which = on.length < families.length ? ` on ${modelsPhrase(on)}` : "";
		return {
			before: "",
			figure: `${promotion.usageFactor}× the usual size`,
			after: `${which} until ${formatShortDay(promotion.endsOn)}`,
		};
	});
}

/** The picked models that the plan has a size for. */
function sizedModels({ families }: PlanValue, models: readonly FamilyId[]) {
	return models.filter((family) => families.has(family));
}

function sizedFacts(
	verdict: PlanVerdict,
	value: PlanValue,
	inputs: FitInputs,
): Fact[] {
	const isPerModel = inputs.unit === "apiUsd" && !inputs.split;
	const held = isPerModel
		? dollarsHeld(value, inputs.models)
		: [weekHeld(verdict, inputs)];
	const shown = isPerModel
		? sizedModels(value, inputs.models)
		: verdict.families;
	return [...held, rate(verdict, inputs), ...boosts(verdict.plan, shown)];
}

/** What is known of a compared plan besides its price and its verdict. */
export function columnFacts(
	column: Column,
	value: PlanValue,
	inputs: FitInputs,
): Fact[] {
	switch (column.kind) {
		case "sized":
			return sizedFacts(column.verdict, value, inputs);
		case "unpriced":
			return [
				...dollarsHeld(value, inputs.models),
				...boosts(value.plan, sizedModels(value, inputs.models)),
			];
		case "gap":
			return column.gap.gap === "model" ? [runs(column.plan)] : [];
		case "unsized":
			return [];
		default:
			return column satisfies never;
	}
}

function runs(plan: Plan): Fact {
	return { before: "Runs ", figure: modelsPhrase(plan.families), after: "" };
}

/** The model to add for a plan that runs none of the picked ones: the first of
 * its own with a known size, or just its first. A plan that can't be weighed is
 * offered one that could size it. None for models that share the week, since
 * another can't stand in for the one that the plan lacks. */
export function modelToAdd(
	column: Column,
	{ plan, families }: PlanValue,
	{ split, models }: Pick<FitInputs, "split" | "models">,
): FamilyId | null {
	if (split) return null;
	if (column.kind === "gap" && column.gap.gap === "model")
		return (
			plan.families.find((family) => families.has(family)) ?? plan.families[0]
		);
	if (!isUnweighed(column)) return null;
	const picked = new Set(models);
	const another = plan.families.find(
		(family) => families.has(family) && !picked.has(family),
	);
	return another ?? null;
}
