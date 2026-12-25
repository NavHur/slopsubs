import type { Effort } from "#/domain/model";
import type {
	PlanFit,
	PlanShort,
	RankedRecommendation as Ranked,
	Recommendation,
} from "#/domain/recommend";
import { familyName } from "./families";
import { type FitInputs, QUIZ_EFFORTS } from "./fit";
import type { ChartPick } from "./fitCharts";
import { formatCount, formatPrice, formatUsd, formatUsdTo } from "./format";

/** The most fraction digits number formatting takes. */
const MAX_DECIMALS = 20;

/** "40%", rounded the way a gauge reads; "<1%" and ">99%" for a share that
 * would round to 0% or 100% without being either. */
export function formatShare(share: number): string {
	const percent = Math.round(share * 100);
	if (share > 0 && percent === 0) return "<1%";
	if (share < 1 && percent === 100) return ">99%";
	return `${percent}%`;
}

/** "$250 of API usage" or "50 Intelligence Index tasks", for a week. */
export function formatAmount(
	inputs: Pick<FitInputs, "unit">,
	amount: number,
	benchmarkName: string,
): string {
	return inputs.unit === "apiUsd"
		? `${formatUsd(amount)} of API usage`
		: `${formatCount(amount)} ${benchmarkName} tasks`;
}

function effortClause(effort: Effort) {
	return effort === "none" ? "with reasoning off" : `at ${effort} effort`;
}

function effortAdjective(effort: Effort) {
	return effort === "none" ? "non-reasoning" : `${effort}-effort`;
}

/**
 * The quiz's answers in one line, above its result: "Opus 5.5 · $250 of API
 * usage a week · no budget".
 */
export function answersSummary(
	inputs: FitInputs,
	benchmarkName: string,
	result: Recommendation,
): string {
	const models = inputs.any
		? "Any flagship"
		: inputs.models.map(familyName).join(" and ");
	const effort = effortMattered(result, inputs)
		? ` ${effortClause(inputs.effort)}`
		: "";
	const budget =
		inputs.budget === null
			? "no budget"
			: `up to ${formatPrice(inputs.budget)} a month`;
	return [
		models,
		`${formatAmount(inputs, inputs.amount, benchmarkName)} a week${effort}`,
		budget,
	].join(" · ");
}

/** Whether a model was priced at the effort asked for, or has no price only
 * because of it. */
function effortMattered(
	result: Recommendation,
	{ effort }: Pick<FitInputs, "effort">,
): boolean {
	return (
		result.priced.some((p) => p.effort === effort) ||
		(result.kind === "unpriced" &&
			result.families.some((f) => f.lacks === "effort"))
	);
}

/** "No single plan", or "No plan within your $50 budget" when one is set. */
function noPlanSubject(budgetUsd: number | null): string {
	return budgetUsd === null
		? "No single plan"
		: `No plan within your ${formatPrice(budgetUsd)} budget`;
}

/**
 * The over-budget plan the headline names: when nothing within the budget fits
 * and paying per token doesn't beat it; null when the headline names none.
 */
export function namedOverBudget(result: Ranked): PlanFit | null {
	return result.fits.length === 0 && !result.apiCheaper
		? result.cheapestOverBudget
		: null;
}

/** The headline when no plan within the budget covers the week. */
function nothingFitsHeadline(result: Ranked): string {
	const { monthlyBudgetUsd } = result;
	const named = namedOverBudget(result);
	if (named) {
		return `${noPlanSubject(monthlyBudgetUsd)} covers this week. ${named.plan.label} does, at ${formatPrice(named.plan.monthlyPriceUsd)} a month.`;
	}
	const [closest] = result.short;
	if (closest) {
		return `${noPlanSubject(monthlyBudgetUsd)} covers this week. ${closest.plan.label} comes closest, at ${formatShare(closest.coverage)} of it and ${formatUsd(closest.shortUsdPerMonth)} a month short.`;
	}
	return monthlyBudgetUsd === null
		? "No plan we can size covers these models."
		: `${noPlanSubject(monthlyBudgetUsd)} covers these models.`;
}

/** Where per-token spend stands against the budget, when plans are all above it. */
function perTokenBudgetClause({ apiUsdPerMonth, monthlyBudgetUsd }: Ranked) {
	if (monthlyBudgetUsd === null) return "";
	const budget = formatPrice(monthlyBudgetUsd);
	return apiUsdPerMonth <= monthlyBudgetUsd
		? `, within your ${budget} budget`
		: `, though that is over your ${budget} budget`;
}

/** The per-token cost, printed only as precisely as it takes to stay on the
 * side of the amount beside it that the true cost is on. */
function costBeside(cost: number, isWithin: (value: number) => boolean) {
	let printed = formatUsd(cost);
	for (let decimals = 2; decimals <= MAX_DECIMALS; decimals++) {
		const shown = Number(printed.replace(/[$,]/g, ""));
		if (isWithin(shown) === isWithin(cost)) break;
		printed = formatUsdTo(cost, decimals);
	}
	return printed;
}

function perTokenLead(cost: string) {
	return `Paying per token is cheaper: about ${cost} a month`;
}

/** The headline when paying per token costs less than every plan that fits. */
function apiCheaperHeadline(result: Ranked): string {
	const [cheapest] = result.fits;
	if (!cheapest) {
		const { apiUsdPerMonth, monthlyBudgetUsd } = result;
		const cost =
			monthlyBudgetUsd === null
				? formatUsd(apiUsdPerMonth)
				: costBeside(apiUsdPerMonth, (value) => value <= monthlyBudgetUsd);
		return `${perTokenLead(cost)}${perTokenBudgetClause(result)}.`;
	}
	const price = cheapest.plan.monthlyPriceUsd;
	const cost = costBeside(result.apiUsdPerMonth, (value) => value < price);
	return `${perTokenLead(cost)}, against ${formatPrice(price)} for ${cheapest.plan.label}.`;
}

/** The section's one-line answer. */
export function verdictHeadline(result: Ranked): string {
	if (result.apiCheaper) return apiCheaperHeadline(result);
	const [cheapest] = result.fits;
	if (!cheapest) return nothingFitsHeadline(result);
	return `${cheapest.plan.label} fits with ${formatShare(1 - cheapest.capUse)} headroom.`;
}

/**
 * The per-token baseline under the verdict, with where the cheaper side next
 * changes: "Paying per token would cost about $1,083 a month; it would win if
 * your usage fell to about $4.62 of API usage a week." When the verdict already
 * says paying per token wins, it gives the usage above which a plan pays off.
 */
export function baselineLine(
	result: Ranked,
	inputs: FitInputs,
	benchmarkName: string,
): string | null {
	const amount =
		result.breakEvenScale === null
			? null
			: formatAmount(
					inputs,
					inputs.amount * result.breakEvenScale,
					benchmarkName,
				);
	if (result.apiCheaper) {
		// The verdict already gives the per-token price.
		return amount && `A plan starts to pay off above about ${amount} a week.`;
	}
	const perMonth = `Paying per token would cost about ${formatUsd(result.apiUsdPerMonth)} a month`;
	return amount
		? `${perMonth}; it would win if your usage fell to about ${amount} a week.`
		: `${perMonth}.`;
}

/**
 * The model an "Any flagship" week runs on, or nothing for chosen models or a
 * model the line already names as `named`.
 */
function anyModelPart(
	families: PlanFit["families"],
	any: boolean,
	named?: PlanFit["families"][number],
): string[] {
	return any && families.length === 1 && families[0] !== named
		? [`runs ${familyName(families[0])}`]
		: [];
}

/** "27% headroom, plus $40 a month of included API credit", for a fit. */
export function fitDetail(fit: PlanFit, any: boolean): string {
	const credit =
		fit.creditUsdPerMonth > 0
			? [
					`plus ${formatUsd(fit.creditUsdPerMonth)} a month of included API credit`,
				]
			: [];
	return [
		...anyModelPart(fit.families, any),
		`${formatShare(1 - fit.capUse)} headroom`,
		...credit,
	].join(", ");
}

/** "Fable 5.2 runs out first", for a plan too small for the week. */
export function shortDetail(short: PlanShort, any: boolean): string {
	return [
		...anyModelPart(short.families, any, short.binding),
		`${familyName(short.binding)} runs out first`,
		`${formatUsd(short.shortUsdPerMonth)} a month short`,
	].join(", ");
}

/** Why the week can't be priced, naming the models with no cost at the effort
 * asked for. It suggests another effort only if a quiz effort would work. */
export function unpricedLine(
	result: Extract<Recommendation, { kind: "unpriced" }>,
	inputs: FitInputs,
	benchmarkName: string,
): string {
	const names = result.families.map((f) => familyName(f.family)).join(", ");
	const cost = result.families.some((f) => f.lacks === "effort")
		? `${effortAdjective(inputs.effort)} cost`
		: "cost";
	const change = QUIZ_EFFORTS.some((e) => result.workingEfforts.includes(e))
		? "effort or benchmark"
		: "benchmark";
	return `${benchmarkName} has no ${cost} for ${names}, so a week of its tasks can't be priced. Try another ${change}, or enter API dollars.`;
}

/**
 * The action that puts the result in the charts, named for what it sets:
 * "Show the 3 cheapest in the charts" when more plans fit than it checks.
 */
export function showInChartsLabel(pick: ChartPick, shown: boolean): string {
	if (shown) return "Shown in the charts";
	return pick.fitCount > pick.plans.length
		? `Show the ${pick.plans.length} cheapest in the charts`
		: "Show these in the charts";
}
