import type { BenchmarkId } from "#/domain/enums";
import type { Effort, FamilyId } from "#/domain/model";
import type { PlanGap, RankedRecommendation } from "#/domain/recommend";
import type { UnpricedFamily } from "#/domain/week-price";
import { BENCHMARK_VIEWS } from "./benchmarks";
import { familyName } from "./families";
import { type FitInputs, runsOnAny } from "./fit";
import { formatBudget } from "./format";
import type { WeekUnit } from "./weekUnit";

const LIST = new Intl.ListFormat("en-US", { type: "conjunction" });
const EITHER = new Intl.ListFormat("en-US", { type: "disjunction" });
/** The most models a sentence names before it counts the rest. */
const MAX_NAMED_MODELS = 3;

/** Budgets to choose from, near the prices plans are sold at. */
export const BUDGETS: readonly number[] = [10, 20, 30, 50, 100, 200, 300, 500];

/** Every one of these models by name: "Opus 5.6, Fable 5.2, and Sonnet 5.6". */
export function allModelNames(models: readonly FamilyId[]): string {
	return LIST.format(models.map(familyName));
}

/** Models by name: "Opus 5.6 and Fable 5.2", "Opus 5.6, Fable 5.2 and 7 more
 * models". */
export function modelsPhrase(models: readonly FamilyId[]): string {
	const names = models.map(familyName);
	return names.length <= MAX_NAMED_MODELS
		? LIST.format(names)
		: `${names.slice(0, 2).join(", ")} and ${names.length - 2} more models`;
}

/** The picked models of which a plan runs none. A week of tasks counts only
 * those with a cost, so it names them when some have none. */
function anyOfThem(
	{ priced }: Pick<RankedRecommendation, "priced">,
	models: readonly FamilyId[],
): string {
	if (priced.length === 0 || priced.length === models.length)
		return "any of your models";
	return priced.length <= MAX_NAMED_MODELS
		? EITHER.format(priced.map(({ family }) => familyName(family)))
		: "any of your models that have a cost";
}

/** What a plan that can't run the week lacks: "Fable 5.2", "any of your models
 * at this effort". */
export function lackedModels(
	{ family, gap }: Pick<PlanGap, "family" | "gap">,
	result: Pick<RankedRecommendation, "priced">,
	inputs: Pick<FitInputs, "models" | "split">,
): string {
	const lacked = runsOnAny(inputs)
		? anyOfThem(result, inputs.models)
		: familyName(family);
	return gap === "effort" ? `${lacked} at this effort` : lacked;
}

/** Where a model lacks a cost: at the effort asked for, or anywhere. */
export function costMissing({ lacks }: Pick<UnpricedFamily, "lacks">) {
	return lacks === "effort" ? "at this effort" : "on this benchmark";
}

/** Which of the week's models a plan runs that have no cost to weigh it by:
 * "Gemini 4 Neon has no cost at this effort". */
export function uncostedModels(
	{ plan }: Pick<PlanGap, "plan">,
	{ unpriced }: Pick<RankedRecommendation, "unpriced">,
): string {
	const runs = new Set(plan.families);
	const own = unpriced.filter(({ family }) => runs.has(family));
	const said = [...Map.groupBy(own, costMissing)].map(([where, group]) =>
		[
			modelsPhrase(group.map(({ family }) => family)),
			group.length > 1 ? "have" : "has",
			`no cost ${where}`,
		].join(" "),
	);
	return LIST.format(said);
}

/** What the week is counted in: "at API prices", "Intelligence Index tasks". */
export function unitPhrase(unit: WeekUnit): string {
	return unit === "apiUsd"
		? "at API prices"
		: `${BENCHMARK_VIEWS[unit satisfies BenchmarkId].tabLabel} tasks`;
}

/** An effort as a sentence names it: "x-high". */
export function effortName(effort: Effort): string {
	return effort === "xhigh" ? "x-high" : effort;
}

/** An effort as a button names it: "X-high". */
export function effortLabel(effort: Effort): string {
	const name = effortName(effort);
	return name.charAt(0).toUpperCase() + name.slice(1);
}

/** How its tasks run: "at high effort". */
export function effortPhrase(effort: Effort): string {
	if (effort === "none") return "with reasoning off";
	return `at ${effortName(effort)} effort`;
}

/** The most a plan may cost: "Up to $50 a month". */
export function budgetPhrase(budget: number | null): string {
	return budget === null
		? "Any price"
		: `Up to ${formatBudget(budget)} a month`;
}
