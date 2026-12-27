import type { Effort, Plan } from "#/domain/model";
import type {
	PlanFit,
	PlanShort,
	RankedRecommendation as Ranked,
	Recommendation,
} from "#/domain/recommend";
import { WEEKS_PER_MONTH } from "#/domain/value";
import { familyName } from "./families";
import type { FitInputs } from "./fit";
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
	aboutIf,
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

/** What an answer costs, as the label on its shelf has it. */
export type AnswerPrice = {
	/** "$4.99*" */
	amount: string;
	/** "a month" */
	period: string;
	/** What work costs in a box used in full: "about $0.67" for each "$100 of
	 * work"; null without a cap. */
	rate: { cost: string; each: string } | null;
};

/** The week's answer: the name on the front of its box, its price, and how the
 * week fits in it. */
export type WeekAnswer = {
	/** The plan, or what stands in for one: "Pay per token". */
	name: string;
	price: AnswerPrice | null;
	/** The whole answer: "Claude Pro holds your week, with 63% to spare." */
	sentence: string;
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

/** "$250 a week". */
export function formatWeek(inputs: FitInputs, benchmarkName: string): string {
	return `${formatAmount(inputs, inputs.amount, benchmarkName)} a week`;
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
		verdict?.kind === "fits" ? unsizedNote(result, verdict) : null,
		onlyEffortNote(result),
		starNote(plansNamed(result, verdict)),
	];
	const note = notes.filter((line) => line !== null).join(" ");
	return { ...answer, note: note || null };
}

/** The name, price and sentence for a week that could be priced. */
function rankedAnswer(result: Ranked, inputs: FitInputs) {
	if (result.apiCheaper) return perTokenAnswer(result);
	const fit = result.fits.at(0) ?? result.cheapestOverBudget;
	if (fit) return planAnswer(fit, result, inputs);
	const [furthest] = result.short;
	return furthest
		? outlasted(furthest, result, inputs)
		: noAnswer("No plan", noPlanLine(result, inputs));
}

/** The plan whose price the answer gives. */
function plansNamed({ apiCheaper, fits }: Ranked, verdict: PlanVerdict | null) {
	const named = apiCheaper ? fits.at(0) : verdict;
	return named ? [named.plan] : [];
}

/** Says when a model's tasks aren't priced at the effort asked for, because it
 * has no named efforts to choose from. */
export function onlyEffortNote({ priced }: Ranked): string | null {
	const names = priced
		.filter(({ effort }) => effort === "default")
		.map(({ family }) => familyName(family));
	if (names.length === 0) return null;
	return names.length === 1
		? `${names[0]} has only one effort, so its tasks are priced at that.`
		: `${LIST.format(names)} have only one effort each, so their tasks are priced at that.`;
}

function noAnswer(name: string, sentence: string): WeekAnswer {
	return { name, price: null, sentence, note: null, verdict: null };
}

/** Narrows a claim about plans to those with a known cap, while some of them
 * have none. */
export function sizedOnly(unsized: readonly Plan[], words: string): string {
	return unsized.length > 0 ? words : "";
}

/** The plans with no known cap that cost less than this one. Any of them might
 * hold the week too. */
export function cheaperUnsized(
	{ unsizedAtAnyPrice }: Ranked,
	{ monthlyPriceUsd }: Plan,
): Plan[] {
	return unsizedAtAnyPrice.filter(
		(plan) => plan.monthlyPriceUsd < monthlyPriceUsd,
	);
}

/** Says that a cheaper plan might hold the week as well as the answer does. */
function unsizedNote(result: Ranked, { plan }: PlanFit): string | null {
	const cheaper = cheaperUnsized(result, plan);
	if (cheaper.length === 0) return null;
	return cheaper.length === 1
		? `${cheaper[0].label} costs less, but its cap isn't known yet.`
		: `${cheaper.length} plans cost less, but their caps aren't known yet.`;
}

/** Narrows a claim about the closest plan to those within the budget. */
export function onBudget({ monthlyBudgetUsd }: Ranked): string {
	return monthlyBudgetUsd === null
		? ""
		: ` on your ${formatBudget(monthlyBudgetUsd)} budget`;
}

/** A plan's price, and what work costs on it when its cap is used in full. */
function planPrice(
	{ plan, basis, weeks }: PlanVerdict,
	{ apiUsdPerMonth }: Ranked,
	{ unit, amount }: FitInputs,
): AnswerPrice {
	const [holds, each] =
		unit === "apiUsd"
			? [(weeks * apiUsdPerMonth) / 100, "$100 of work"]
			: [weeks * amount * WEEKS_PER_MONTH, "task"];
	const cost = `${aboutIf(basis)}${formatCost(plan.monthlyPriceUsd / holds)}`;
	return {
		amount: markedPrice(plan),
		period: "a month",
		rate: holds > 0 ? { cost, each } : null,
	};
}

/** The cheapest plan that holds the week, even when it is over the budget. */
function planAnswer(fit: PlanFit, result: Ranked, inputs: FitInputs) {
	const { fits, monthlyBudgetUsd } = result;
	const holds = `${fit.plan.label} holds your week, with ${toSpare(fit)}.`;
	const overBudget = fits.length === 0 && monthlyBudgetUsd !== null;
	return {
		name: fit.plan.label,
		price: planPrice(fit, result, inputs),
		sentence: overBudget
			? `${holds} No plan ${sizedOnly(result.unsized, "we can size ")}within your ${formatBudget(monthlyBudgetUsd)} budget does.`
			: holds,
		verdict: fit,
	} satisfies Omit<WeekAnswer, "note">;
}

function outlasted(furthest: PlanShort, result: Ranked, inputs: FitInputs) {
	return {
		name: furthest.plan.label,
		price: planPrice(furthest, result, inputs),
		sentence: `${furthest.plan.label} comes closest to holding your week${sizedOnly(result.unsized, " of the plans we can size")}${onBudget(result)}, but runs out ${lastDay(furthest)}.`,
		verdict: furthest,
	} satisfies Omit<WeekAnswer, "note">;
}

/** How far the plan that gets furthest goes, and what is left to pay for. */
function shortNote(furthest: PlanShort, { apiUsdPerMonth }: Ranked): string {
	return `It holds ${shareCovered(furthest)}. ${restOfWeek(furthest)}, and the whole week ${formatCost(apiUsdPerMonth)}.`;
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
			: `${sizedOnly(result.unsized, "we can size ")}within your ${formatBudget(monthlyBudgetUsd)} budget`;
	return gaps.some(({ gap }) => gap === "effort")
		? `No plan ${plans} runs ${named} ${effortPhrase(effort)}.`
		: `No plan ${plans} includes ${named}.`;
}

/** The answer when paying per token costs less than every plan that fits. */
function perTokenAnswer(result: Ranked) {
	const sentence = `Paying per token costs less than any plan ${sizedOnly(result.unsizedAtAnyPrice, "we can size ")}that holds your week. ${perTokenAgainst(result)}`;
	return {
		name: "Pay per token",
		price: {
			amount: perTokenCost(result),
			period: "a month at API prices",
			rate: null,
		},
		sentence: sentence.trim(),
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
export function costBeside(cost: number, isWithin: (value: number) => boolean) {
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
	return `${cost} It would be the cheaper way only if your week fell to ${formatAmount(inputs, under(edge), benchmarkName)}.`;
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
	if (result.families.length === 0)
		return "This week has no price, because no plan here runs a flagship model. Pick the models you use instead.";
	const names = LIST.format(result.families.map((f) => familyName(f.family)));
	const cost = result.families.some((f) => f.lacks === "effort")
		? `${effortAdjective(effort)} cost`
		: "cost";
	const change =
		result.workingEfforts.length > 0 ? "effort or benchmark" : "benchmark";
	return `This week has no price, because ${benchmarkName} has no ${cost} for ${names}. Try another ${change}, or set the week at API prices.`;
}

/** The action that puts the plans that hold the week in the charts, named for
 * the ones that go in: the cheapest few when more of them hold it. */
export function showInChartsLabel(
	{ plans, fitCount }: ChartPick,
	shown: boolean,
): string {
	if (shown) return `See ${plans.length > 1 ? "them" : "it"} in the charts`;
	if (fitCount > plans.length)
		return `Chart the ${plans.length} cheapest that hold the week`;
	return fitCount > 1
		? `Chart the ${fitCount} plans that hold the week`
		: "Chart the plan that holds the week";
}
