// What the page says over the lineup: how the compared plans do on the week.

import type { Plan, PlanId } from "#/domain/model";
import type {
	PlanFit,
	RankedRecommendation as Ranked,
	Recommendation,
} from "#/domain/recommend";
import type { FitInputs } from "./fit";
import { formatBudget } from "./format";
import { type Column, isUnweighed } from "./lineup";
import { lastDay, markedPrice, toSpare } from "./verdictCopy";
import {
	cheaperUnsized,
	noPlanLine,
	onBudget,
	onlyEffortNote,
	perTokenCost,
	sizedOnly,
	uncountedNote,
	unpricedReason,
} from "./weekCopy";

type Headline = {
	title: string;
	/** What the title rests on, or what to do; empty when it says it all. */
	note: string;
	/** What the title gives the price of. */
	named: PlanId | "api" | null;
	/** A plan that does better than the compared ones, to add to them. */
	better: Plan | null;
};

type Compared = {
	columns: readonly Column[];
	inputs: FitInputs;
	/** Whether paying per token stands beside the plans. */
	showsApi: boolean;
	benchmarkName: string;
};

/** The cheapest plan that holds the week, over the budget or not. */
function bestFit({ fits, cheapestOverBudget }: Ranked): PlanFit | null {
	return fits.at(0) ?? cheapestOverBudget;
}

function forPrice(plan: Plan): string {
	return `for ${markedPrice(plan)} a month`;
}

/** What the page says about the compared plans. */
export function headline(result: Recommendation, compared: Compared): Headline {
	if (result.kind === "unpriced") return unpriced(result, compared);
	const said = weighed(result, compared);
	const { inputs, benchmarkName } = compared;
	const notes = [
		said.note,
		onlyEffortNote(result),
		uncountedNote(result, inputs, benchmarkName),
	];
	return { ...said, note: notes.filter(Boolean).join(" ") };
}

function weighed(result: Ranked, compared: Compared): Headline {
	const { columns, showsApi } = compared;
	if (columns.length === 0) return nothingPicked(result, compared);
	if (result.apiCheaper && showsApi) return perToken(result);
	const held = columns
		.flatMap((column) => (column.kind === "sized" ? [column.verdict] : []))
		.find((verdict) => verdict.kind === "fits");
	return held ? holding(held, result, compared) : noneHolding(result, compared);
}

function unpriced(
	result: Extract<Recommendation, { kind: "unpriced" }>,
	{ inputs, benchmarkName }: Compared,
): Headline {
	const picksNone = inputs.models.length === 0;
	return {
		title: picksNone ? "Pick a model." : "This week has no price.",
		note: picksNone
			? "The plans are weighed on the models you pick."
			: unpricedReason(result, inputs, benchmarkName),
		named: null,
		better: null,
	};
}

function nothingPicked(result: Ranked, { inputs }: Compared): Headline {
	const best = bestFit(result);
	const better = best?.plan ?? result.short.at(0)?.plan ?? null;
	const does = best
		? `holds your week ${forPrice(best.plan)}`
		: `comes closest to holding your week${onBudget(result)}`;
	return {
		title: "Pick the plans to compare.",
		note: better ? `${better.label} ${does}.` : noPlanLine(result, inputs),
		named: null,
		better,
	};
}

/** Paying per token costs less than every plan that holds the week. */
function perToken(result: Ranked): Headline {
	const { apiUsdPerMonth, monthlyBudgetUsd: budget } = result;
	const best = bestFit(result);
	const sized = sizedOnly(result.unsizedAtAnyPrice, "we can size ");
	const notes = [
		budget !== null &&
			apiUsdPerMonth > budget &&
			`That is over your ${formatBudget(budget)} budget.`,
		best &&
			`The cheapest plan ${sized}that holds your week is ${best.plan.label}, ${forPrice(best.plan)}.`,
	];
	return {
		title: `Paying per token is cheapest, at ${perTokenCost(result)} a month.`,
		note: notes.filter(Boolean).join(" "),
		named: "api",
		better: null,
	};
}

function holding(
	held: PlanFit,
	result: Ranked,
	{ columns }: Compared,
): Headline {
	const { label, id, monthlyPriceUsd } = held.plan;
	const best = bestFit(result) ?? held;
	// Another may hold more at the same price, which is no better a deal.
	const isCheapest = best.plan.monthlyPriceUsd === monthlyPriceUsd;
	const price = forPrice(held.plan);
	const isCheaperUnweighed = columns.some(
		(column) =>
			isUnweighed(column) && column.plan.monthlyPriceUsd < monthlyPriceUsd,
	);
	const ofThese = `Of these${isCheaperUnweighed ? " that we can size" : ""}`;
	return {
		title:
			isCheapest || columns.length === 1
				? `${label} holds your week ${price}.`
				: `${ofThese}, ${label} holds your week for the least, ${markedPrice(held.plan)} a month.`,
		note: isCheapest
			? `${nothingCheaper(held, result)} It leaves ${toSpare(held)}.`
			: `${best.plan.label} holds it ${forPrice(best.plan)}${overBudget(result)}.`,
		named: id,
		better: isCheapest ? null : best.plan,
	};
}

/** That no other plan holds the week for less, or none within the budget. */
function nothingCheaper(held: PlanFit, result: Ranked): string {
	const { apiCheaper, fits, monthlyBudgetUsd, unsized } = result;
	// The visitor compares no price per token, so nothing else says it is less.
	if (apiCheaper)
		return `Paying per token would cost less, ${perTokenCost(result)} a month.`;
	if (fits.length === 0 && monthlyBudgetUsd !== null)
		return `No plan ${sizedOnly(unsized, "we can size ")}within your ${formatBudget(monthlyBudgetUsd)} budget does.`;
	return `No plan ${sizedOnly(cheaperUnsized(result, held.plan), "we can size ")}does it for less.`;
}

/** Says that the plan named is over the budget, when none within it holds. */
function overBudget({ monthlyBudgetUsd: budget, fits }: Ranked): string {
	return budget !== null && fits.length === 0
		? `, over your ${formatBudget(budget)} budget`
		: "";
}

function noneHolding(result: Ranked, compared: Compared): Headline {
	const best = bestFit(result);
	if (!best) return nothingHolds(result, compared);
	return {
		title: noneTitle(compared.columns),
		note: `${best.plan.label} holds it ${forPrice(best.plan)}${overBudget(result)}.`,
		named: null,
		better: best.plan,
	};
}

/** That the compared plans don't hold the week, or that it can't be said. */
function noneTitle(columns: readonly Column[]): string {
	const [only, ...others] = columns;
	const { label } = only.plan;
	if (others.length > 0) {
		const isSure = !columns.some(isUnweighed);
		return `None of these ${isSure ? "" : "that we can size "}holds your week.`;
	}
	if (only.kind === "sized" && only.verdict.kind === "short")
		return `${label} runs out ${lastDay(only.verdict)}.`;
	return isUnweighed(only)
		? `Nobody knows if ${label} holds your week.`
		: `${label} can't run your week.`;
}

/** No plan at any price holds the week. */
function nothingHolds(result: Ranked, { columns, inputs }: Compared): Headline {
	const [furthest] = result.short;
	if (!furthest)
		return {
			title: noPlanLine(result, inputs),
			note: "",
			named: null,
			better: null,
		};
	const { plan } = furthest;
	const isShown = columns.some((column) => column.plan.id === plan.id);
	return {
		title: `No plan ${sizedOnly(result.unsizedAtAnyPrice, "we can size ")}holds this week.`,
		note: `${plan.label} comes closest${onBudget(result)}, but runs out ${lastDay(furthest)}.`,
		named: isShown ? plan.id : null,
		better: isShown ? null : plan,
	};
}
