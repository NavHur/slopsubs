import type { Effort, Plan } from "#/domain/model";
import type {
	PlanFit,
	PlanShort,
	RankedRecommendation as Ranked,
	Recommendation,
} from "#/domain/recommend";
import { familyName } from "./families";
import type { FitInputs } from "./fit";
import { formatCount, formatPrice, formatUsd, formatUsdTo } from "./format";
import { effortPhrase } from "./questionCopy";
import {
	lastDay,
	markedPrice,
	type PlanVerdict,
	restOfWeek,
	shareCovered,
	starNote,
	toSpare,
} from "./verdictCopy";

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
		? formatUsd(amount)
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

/** The plan whose price the answer gives, if it gives one. */
function plansPriced(
	{ apiCheaper, fits }: Ranked,
	verdict: PlanVerdict | null,
): Plan[] {
	const priced = apiCheaper ? fits.at(0) : verdict;
	return priced ? [priced.plan] : [];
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

/** The cheapest plan that covers the week, even when it is over the budget. */
function planAnswer(fit: PlanFit, { fits, monthlyBudgetUsd }: Ranked) {
	const overBudget = fits.length === 0 && monthlyBudgetUsd !== null;
	return {
		name: fit.plan.label,
		weeks: fit.weeks,
		sentence: {
			lead: "covers it for ",
			stressed: `${markedPrice(fit.plan)} a month`,
			tail: overBudget
				? `. No plan within your ${formatPrice(monthlyBudgetUsd)} budget does.`
				: `, with ${toSpare(fit)}.`,
		},
		verdict: fit,
	} satisfies Omit<WeekAnswer, "note">;
}

function outlasted(furthest: PlanShort, { monthlyBudgetUsd }: Ranked) {
	const within =
		monthlyBudgetUsd === null
			? ""
			: ` on your ${formatPrice(monthlyBudgetUsd)} budget`;
	const price = `${markedPrice(furthest.plan)} a month`;
	return {
		name: furthest.plan.label,
		weeks: furthest.weeks,
		sentence: {
			lead: `gets furthest${within}, for ${price}, and still runs out `,
			stressed: lastDay(furthest),
			tail: ".",
		},
		verdict: furthest,
	} satisfies Omit<WeekAnswer, "note">;
}

/** How far the plan that gets furthest goes, and what is left to pay for. */
function shortNote(furthest: PlanShort, { apiUsdPerMonth }: Ranked): string {
	return `It covers ${shareCovered(furthest)}. ${restOfWeek(furthest)}, and the whole week about ${formatUsd(apiUsdPerMonth)}.`;
}

function noPlanLine(
	{ monthlyBudgetUsd, gaps }: Ranked,
	{ any, models, effort }: FitInputs,
): string {
	const [only] = models;
	const named = any || models.length > 1 ? "these models" : familyName(only);
	const plans =
		monthlyBudgetUsd === null
			? "we can size"
			: `within your ${formatPrice(monthlyBudgetUsd)} budget`;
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
			lead: "costs about ",
			stressed: `${perTokenCost(result)} a month`,
			tail: `, less than any plan that covers it. ${perTokenAgainst(result)}`,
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
		? formatUsd(apiUsdPerMonth)
		: costBeside(apiUsdPerMonth, (value) => value <= monthlyBudgetUsd);
}

function perTokenAgainst(result: Ranked): string {
	const [cheapest] = result.fits;
	const { apiUsdPerMonth, monthlyBudgetUsd } = result;
	if (cheapest)
		return `The cheapest, ${cheapest.plan.label}, is ${markedPrice(cheapest.plan)}.`;
	if (monthlyBudgetUsd === null) return "";
	const side = apiUsdPerMonth <= monthlyBudgetUsd ? "within" : "still over";
	return `That is ${side} your ${formatPrice(monthlyBudgetUsd)} budget.`;
}

/** A cost printed only as precisely as it takes to stay on the side of the
 * amount beside it that the true cost is on. */
function costBeside(cost: number, isWithin: (value: number) => boolean) {
	let printed = formatUsd(cost);
	for (let decimals = 2; decimals <= MAX_DECIMALS; decimals++) {
		const shown = Number(printed.replace(/[$,]/g, ""));
		if (isWithin(shown) === isWithin(cost)) break;
		printed = formatUsdTo(cost, decimals);
	}
	return printed;
}

/** What the week costs per token, and the week where the cheaper side changes. */
function perTokenNote(
	{ apiCheaper, apiUsdPerMonth, breakEvenScale }: Ranked,
	inputs: FitInputs,
	benchmarkName: string,
): string | null {
	const edge =
		breakEvenScale === null
			? null
			: formatAmount(inputs, inputs.amount * breakEvenScale, benchmarkName);
	// The answer itself already gives the per-token price.
	if (apiCheaper)
		return edge && `A plan starts to pay off above about ${edge} a week.`;
	const cost = `Paying per token would cost about ${formatUsd(apiUsdPerMonth)} a month.`;
	return edge
		? `${cost} It would cost less if your week fell to about ${edge}.`
		: cost;
}

function effortAdjective(effort: Effort) {
	return effort === "none" ? "non-reasoning" : `${effort}-effort`;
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
