import type { Effort, Plan } from "#/domain/model";
import type { RankedRecommendation as Ranked } from "#/domain/recommend";
import type { UnpricedFamily, UnpricedWeek } from "#/domain/week-price";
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

/** The most fraction digits number formatting takes. */
const MAX_DECIMALS = 20;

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
function formatAmount(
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

/** Narrows a claim about the closest plan to those within the budget. */
export function onBudget({ monthlyBudgetUsd }: Ranked): string {
	return monthlyBudgetUsd === null
		? ""
		: ` on your ${formatBudget(monthlyBudgetUsd)} budget`;
}

/** Why no plan can be weighed on the week: none that we can size runs it. */
export function noPlanLine(
	result: Ranked,
	{ models, split, effort }: FitInputs,
): string {
	const { monthlyBudgetUsd, gaps } = result;
	const [only, ...others] = models.map(familyName);
	const some = split ? "all" : "any";
	const named = others.length > 0 ? `${some} of your models` : only;
	const plans =
		monthlyBudgetUsd === null
			? "we can size"
			: `${sizedOnly(result.unsized, "we can size ")}within your ${formatBudget(monthlyBudgetUsd)} budget`;
	return gaps.some(({ gap }) => gap === "effort")
		? `No plan ${plans} runs ${named} ${effortPhrase(effort)}.`
		: `No plan ${plans} runs ${named}.`;
}

/** What the week costs per token over a month, precise enough to read as on
 * its true side of the budget and of the cheapest plan that holds the week. */
export function perTokenCost({
	apiUsdPerMonth,
	fits,
	cheapestOverBudget,
	monthlyBudgetUsd,
}: Ranked): string {
	const best = fits.at(0) ?? cheapestOverBudget;
	const price = best?.plan.monthlyPriceUsd ?? Infinity;
	const budget = monthlyBudgetUsd ?? Infinity;
	return costBeside(
		apiUsdPerMonth,
		(value) => Number(value < price) + Number(value <= budget),
	);
}

/** The week at which the cheaper side changes between the plans and paying per
 * token; null when there is none. */
export function perTokenEdge(
	{ apiCheaper, breakEvenScale, paysOffBelow }: Ranked,
	inputs: FitInputs,
	benchmarkName: string,
): string | null {
	if (breakEvenScale === null) return null;
	const edge = inputs.amount * breakEvenScale;
	if (apiCheaper)
		return `${paysOffBelow ? "The next plan" : "A plan"} starts to pay off above ${formatAmount(inputs, edge, benchmarkName)} a week`;
	// A week set to the amount as printed must be on the cheaper side.
	const under = inputs.unit === "apiUsd" ? costUnder : countUnder;
	return `The cheaper way only for a week of ${formatAmount(inputs, under(edge), benchmarkName)} or less`;
}

/** A cost printed only as precisely as it takes to stay where the true cost is
 * among the amounts beside it. `place` counts the ones it is within. */
export function costBeside(cost: number, place: (value: number) => number) {
	let printed = formatCost(cost);
	for (let decimals = 2; decimals <= MAX_DECIMALS; decimals++) {
		const shown = Number(printed.replace(/[$,]/g, ""));
		if (place(shown) === place(cost)) break;
		printed = formatUsdTo(cost, decimals);
	}
	return printed;
}

function effortAdjective(effort: Effort) {
	return effort === "none" ? "non-reasoning" : `${effortName(effort)}-effort`;
}

/** Which models have no cost at the effort asked for: "Intelligence Index has
 * no max-effort cost for Gemini 4 Neon". */
function missingCost(
	families: readonly UnpricedFamily[],
	{ effort }: Pick<FitInputs, "effort">,
	benchmarkName: string,
): string {
	const byCost = Map.groupBy(families, ({ lacks }) =>
		lacks === "effort" ? `${effortAdjective(effort)} cost` : "cost",
	);
	const said = [...byCost].map(([cost, group]) => {
		const names = group.map(({ family }) => familyName(family));
		return `no ${cost} for ${LIST.format(names)}`;
	});
	return `${benchmarkName} has ${said.join(", and ")}`;
}

/** Why the week can't be priced. It suggests another effort only if one would
 * work. */
export function unpricedReason(
	{ families, workingEfforts }: UnpricedWeek,
	inputs: Pick<FitInputs, "effort">,
	benchmarkName: string,
): string {
	const change =
		workingEfforts.length > 0 ? "effort or benchmark" : "benchmark";
	return `${missingCost(families, inputs, benchmarkName)}. Try another ${change}, or count your week in dollars.`;
}

/** Says when the week is counted on only some of the picked models; null when
 * they all have a cost. */
export function uncountedNote(
	{ unpriced }: Pick<Ranked, "unpriced">,
	inputs: Pick<FitInputs, "effort">,
	benchmarkName: string,
): string | null {
	return unpriced.length > 0
		? `${missingCost(unpriced, inputs, benchmarkName)}, so only your other models count.`
		: null;
}
