import { priceLadder } from "#/domain/ladder";
import type { Effort, Plan } from "#/domain/model";
import type {
	PlanFit,
	PlanGap,
	PlanShort,
	RankedRecommendation as Ranked,
	Recommendation,
} from "#/domain/recommend";
import { familyName } from "./families";
import { ANY_FAMILIES, type FitInputs } from "./fit";
import {
	costUnder,
	countUnder,
	formatBudget,
	formatCost,
	formatCount,
	formatUsdTo,
} from "./format";
import { effortName, effortPhrase } from "./questionCopy";
import {
	eitherOf,
	lastDay,
	markedPrice,
	type PlanVerdict,
	restOfWeek,
	shareCovered,
	starNote,
	toSpare,
} from "./verdictCopy";
import type { ChartPick } from "./weekCharts";

/** The most fraction digits number formatting takes. */
const MAX_DECIMALS = 20;

/**
 * The week's answer: a name drawn as far across the week as it lasts, and the
 * sentence the name begins, with the part to stress set apart.
 */
export type WeekAnswer = {
	/** The plan, or what stands in for one: "Pay per token". */
	name: string;
	/** How many weeks like this one it covers. */
	weeks: number;
	sentence: { lead: string; stressed: string; tail: string };
	/** How paying per token compares, and what the figures leave unsaid. */
	note: string | null;
	/** The plan's verdict; null when the answer isn't a plan. */
	verdict: PlanVerdict | null;
};

const LIST = new Intl.ListFormat("en-US", { type: "conjunction" });

/** "40%", rounded the way a gauge reads; "<1%" and ">99%" for a share that
 * would round to 0% or 100% without being either. */
export function formatShare(share: number): string {
	const percent = Math.round(share * 100);
	if (share > 0 && percent === 0) return "<1%";
	if (share < 1 && percent === 100) return ">99%";
	return `${percent}%`;
}

/** "$250" at API prices, or "50 Intelligence Index tasks". */
export function formatAmount(
	{ unit }: Pick<FitInputs, "unit">,
	amount: number,
	benchmarkName: string,
): string {
	return unit === "apiUsd"
		? formatCost(amount)
		: `${formatCount(amount)} ${benchmarkName} tasks`;
}

/** The week's answer: the cheapest way to cover it, or what comes closest. */
export function weekAnswer(
	result: Recommendation,
	inputs: FitInputs,
	benchmarkName: string,
): WeekAnswer {
	if (result.kind === "unpriced")
		return noAnswer("No price", unpricedLine(result, inputs, benchmarkName));
	const answer = rankedAnswer(result, inputs);
	const { verdict } = answer;
	const notes = [
		verdict?.kind === "short"
			? shortNote(verdict, result)
			: perTokenNote(result, inputs, benchmarkName),
		onlyEffortNote(result),
		starNote(plansPriced(result, verdict)),
	];
	const note = notes.filter((line) => line !== null).join(" ");
	return { ...answer, note: note || null };
}

/** The name and sentence for a week that could be priced. */
function rankedAnswer(result: Ranked, inputs: FitInputs) {
	if (result.apiCheaper) return perTokenAnswer(result);
	const fit = result.fits.at(0) ?? result.cheapestOverBudget;
	if (fit) return planAnswer(fit, result);
	const [furthest] = result.short;
	return furthest
		? outlasted(furthest, result)
		: noAnswer("No plan", noPlanLine(result, inputs));
}

/** The plans whose price the answer gives, or only the strip shows: those over
 * the budget have no lane of their own to explain a star on it. */
function plansPriced(
	{ apiCheaper, apiUsdPerMonth, fits, reaches, overBudget }: Ranked,
	verdict: PlanVerdict | null,
): Plan[] {
	const priced = apiCheaper ? fits.at(0) : verdict;
	const unlisted = new Set(overBudget);
	const inStrip = priceLadder(reaches, apiUsdPerMonth).flatMap(({ plan }) =>
		plan && unlisted.has(plan) ? [plan] : [],
	);
	return priced ? [priced.plan, ...inStrip] : inStrip;
}

/** Says when a model's tasks aren't priced at the effort asked for, because it
 * has no named efforts to choose from. */
function onlyEffortNote({ priced }: Ranked): string | null {
	const names = priced
		.filter(({ effort }) => effort === "default")
		.map(({ family }) => familyName(family));
	if (names.length === 0) return null;
	return names.length === 1
		? `${names[0]} has only one effort, so its tasks are priced at that.`
		: `${LIST.format(names)} have only one effort each, so their tasks are priced at that.`;
}

function noAnswer(name: string, lead: string): WeekAnswer {
	return {
		name,
		weeks: 0,
		sentence: { lead, stressed: "", tail: "" },
		note: null,
		verdict: null,
	};
}

/** Narrows a claim about every plan to those with a known cap. */
function sizedOnly({ unsized }: Ranked, words: string): string {
	return unsized.length > 0 ? words : "";
}

/** The cheapest plan that covers the week, even when it is over the budget. */
function planAnswer(fit: PlanFit, result: Ranked) {
	const { fits, monthlyBudgetUsd } = result;
	const overBudget = fits.length === 0 && monthlyBudgetUsd !== null;
	return {
		name: fit.plan.label,
		weeks: fit.weeks,
		sentence: {
			lead: "covers it for ",
			stressed: `${markedPrice(fit.plan)} a month`,
			tail: overBudget
				? `, with ${toSpare(fit)}. No plan ${sizedOnly(result, "we can size ")}within your ${formatBudget(monthlyBudgetUsd)} budget does.`
				: `, with ${toSpare(fit)}.`,
		},
		verdict: fit,
	} satisfies Omit<WeekAnswer, "note">;
}

function outlasted(furthest: PlanShort, result: Ranked) {
	const { monthlyBudgetUsd } = result;
	const within =
		monthlyBudgetUsd === null
			? ""
			: ` on your ${formatBudget(monthlyBudgetUsd)} budget`;
	// Kept on one line, like the price the sentence stresses for other weeks.
	const price = `${markedPrice(furthest.plan)}\u00A0a\u00A0month`;
	return {
		name: furthest.plan.label,
		weeks: furthest.weeks,
		sentence: {
			lead: `gets furthest${sizedOnly(result, " of the plans we can size")}${within}, for ${price}, and still runs out `,
			stressed: lastDay(furthest),
			tail: ".",
		},
		verdict: furthest,
	} satisfies Omit<WeekAnswer, "note">;
}

/** How far the plan that gets furthest goes, and what is left to pay for. */
function shortNote(furthest: PlanShort, { apiUsdPerMonth }: Ranked): string {
	return `It covers ${shareCovered(furthest)}. ${restOfWeek(furthest)}, and the whole week ${formatCost(apiUsdPerMonth)}.`;
}

function noPlanLine(
	result: Ranked,
	{ any, models, effort }: FitInputs,
): string {
	const { monthlyBudgetUsd, gaps } = result;
	const [only] = models;
	const named = any || models.length > 1 ? "these models" : familyName(only);
	const plans =
		monthlyBudgetUsd === null
			? "we can size"
			: `${sizedOnly(result, "we can size ")}within your ${formatBudget(monthlyBudgetUsd)} budget`;
	return gaps.some(({ gap }) => gap === "effort")
		? `${plans} runs ${named} ${effortPhrase(effort)}.`
		: `${plans} includes ${named}.`;
}

/** The answer when paying per token costs less than every plan that fits. */
function perTokenAnswer(result: Ranked) {
	return {
		name: "Pay per token",
		weeks: 1,
		sentence: {
			lead: "costs ",
			stressed: `${perTokenCost(result)} a month`,
			tail: `, less than any plan ${sizedOnly(result, "we can size ")}that covers it. ${perTokenAgainst(result)}`,
		},
		verdict: null,
	} satisfies Omit<WeekAnswer, "note">;
}

/** The per-token cost, precise enough to read as under the cheapest plan that
 * fits, or on its true side of a budget no fitting plan is within. */
function perTokenCost({ apiUsdPerMonth, fits, monthlyBudgetUsd }: Ranked) {
	const [cheapest] = fits;
	if (cheapest)
		return costBeside(
			apiUsdPerMonth,
			(value) => value < cheapest.plan.monthlyPriceUsd,
		);
	return monthlyBudgetUsd === null
		? formatCost(apiUsdPerMonth)
		: costBeside(apiUsdPerMonth, (value) => value <= monthlyBudgetUsd);
}

function perTokenAgainst(result: Ranked): string {
	const [cheapest] = result.fits;
	const { apiUsdPerMonth, monthlyBudgetUsd } = result;
	if (cheapest)
		return `The cheapest, ${cheapest.plan.label}, is ${markedPrice(cheapest.plan)}.`;
	if (monthlyBudgetUsd === null) return "";
	const side = apiUsdPerMonth <= monthlyBudgetUsd ? "within" : "still over";
	return `That is ${side} your ${formatBudget(monthlyBudgetUsd)} budget.`;
}

/** A cost printed only as precisely as it takes to stay on the side of the
 * amount beside it that the true cost is on. */
function costBeside(cost: number, isWithin: (value: number) => boolean) {
	let printed = formatCost(cost);
	for (let decimals = 2; decimals <= MAX_DECIMALS; decimals++) {
		const shown = Number(printed.replace(/[$,]/g, ""));
		if (isWithin(shown) === isWithin(cost)) break;
		printed = formatUsdTo(cost, decimals);
	}
	return printed;
}

/** What the week costs per token, and the week where the cheaper side changes. */
function perTokenNote(
	result: Ranked,
	inputs: FitInputs,
	benchmarkName: string,
): string | null {
	const { apiCheaper, apiUsdPerMonth, breakEvenScale } = result;
	const edge = breakEvenScale === null ? null : inputs.amount * breakEvenScale;
	// The answer itself already gives the per-token price.
	if (apiCheaper)
		return edge === null
			? null
			: payOffNote(result, formatAmount(inputs, edge, benchmarkName));
	const cost = `Paying per token would cost ${formatCost(apiUsdPerMonth)} a month.`;
	if (edge === null) return cost;
	// A week set to the amount as printed must be on the cheaper side.
	const under = inputs.unit === "apiUsd" ? costUnder : countUnder;
	return `${cost} It would cost less if your week fell to ${formatAmount(inputs, under(edge), benchmarkName)}.`;
}

/** Where a plan starts to pay off: the next one, when one already does on a
 * smaller week. */
function payOffNote({ paysOffBelow }: Ranked, edge: string): string {
	const plan = paysOffBelow ? "The next plan" : "A plan";
	return `${plan} starts to pay off above ${edge} a week.`;
}

function effortAdjective(effort: Effort) {
	return effort === "none" ? "non-reasoning" : `${effortName(effort)}-effort`;
}

/** Why the week can't be priced, naming the models with no cost at the effort
 * asked for. It suggests another effort only if one would work. */
function unpricedLine(
	result: Extract<Recommendation, { kind: "unpriced" }>,
	{ effort }: FitInputs,
	benchmarkName: string,
): string {
	const names = LIST.format(result.families.map((f) => familyName(f.family)));
	const cost = result.families.some((f) => f.lacks === "effort")
		? `${effortAdjective(effort)} cost`
		: "cost";
	const change =
		result.workingEfforts.length > 0 ? "effort or benchmark" : "benchmark";
	return `for this week, because ${benchmarkName} has no ${cost} for ${names}. Try another ${change}, or set the week at API prices.`;
}

/** The plans that run none of the flagships the week could be priced for. */
function flagshipGaps({ gaps, priced }: Ranked): string[] {
	const families =
		priced.length > 0 ? priced.map((p) => p.family) : ANY_FAMILIES;
	const effort = priced.length > 0 ? " at this effort" : "";
	return labelled(
		`Without ${eitherOf(families.map(familyName))}${effort}`,
		gaps.map((g) => g.plan),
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
	{ any }: Pick<FitInputs, "any">,
): string[] {
	const { apiCheaper, fits, cheapestOverBudget, overBudget } = result;
	const answered = !apiCheaper && fits.length === 0 && cheapestOverBudget?.plan;
	return [
		...(any ? flagshipGaps(result) : gapLines(result.gaps)),
		...labelled("With no known cap yet", result.unsized),
		...labelled(
			"Over your budget",
			overBudget.filter((plan) => plan !== answered),
		),
	];
}

/** The action that puts the plans that cover the week in the charts, named for
 * the ones that go in: the cheapest few when more of them cover it. */
export function showInChartsLabel(
	{ plans, fitCount }: ChartPick,
	shown: boolean,
): string {
	if (shown) return `See ${plans.length > 1 ? "them" : "it"} in the charts`;
	if (fitCount > plans.length)
		return `Chart the ${plans.length} cheapest that cover the week`;
	return fitCount > 1
		? `Chart the ${fitCount} plans that cover the week`
		: "Chart the plan that covers the week";
}
