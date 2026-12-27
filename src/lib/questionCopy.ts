import type { BenchmarkId } from "#/domain/enums";
import type { Effort } from "#/domain/model";
import { BENCHMARK_VIEWS } from "./benchmarks";
import { familyName } from "./families";
import type { FitInputs } from "./fit";
import { formatBudget } from "./format";
import type { WeekUnit } from "./weekUnit";

const LIST = new Intl.ListFormat("en-US", { type: "conjunction" });
/** The most models the question names before it counts the rest. */
const MAX_NAMED_MODELS = 3;

/** Budgets to choose from, near the prices plans are sold at. */
export const BUDGETS: readonly number[] = [10, 20, 30, 50, 100, 200, 300, 500];

/** The week's models: "any flagship model", "Opus 5.6 and Fable 5.2". */
export function modelsPhrase({
	any,
	models,
}: Pick<FitInputs, "any" | "models">): string {
	if (any) return "any flagship model";
	const names = models.map(familyName);
	return names.length <= MAX_NAMED_MODELS
		? LIST.format(names)
		: `${names.slice(0, 2).join(", ")} and ${names.length - 2} more models`;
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

/** The most the plan may cost: "for up to $50 a month". */
export function budgetPhrase(budget: number | null): string {
	return budget === null
		? "on any budget"
		: `for up to ${formatBudget(budget)} a month`;
}
