import type { Plan, PlanId } from "#/domain/model";
import type { Recommendation } from "#/domain/recommend";

/** What sets a plan aside for the week, whatever else is compared: it can't run
 * the models, they have no cost to weigh it by, it costs more than the budget,
 * or nobody knows its size. */
export type PlanLack = "models" | "cost" | "budget" | "size";

/** The plans that are set aside, each with the first of these that it lacks. */
export function planLacks(
	result: Recommendation,
): ReadonlyMap<PlanId, PlanLack> {
	if (result.kind === "unpriced") return new Map();
	const { gapsAtAnyPrice, overBudget, unsizedAtAnyPrice } = result;
	// Of two entries for one plan, a map keeps the later.
	return new Map<PlanId, PlanLack>([
		...unsizedAtAnyPrice.map(({ id }) => [id, "size"] as const),
		...overBudget.map(({ id }) => [id, "budget"] as const),
		...gapsAtAnyPrice.map(
			({ plan, gap }) => [plan.id, gap === "cost" ? "cost" : "models"] as const,
		),
	]);
}

/** Each lack in the words after a plan's name. */
export const LACK_WORDS = {
	models: "can't run your week",
	cost: "no cost for its models",
	budget: "over your budget",
	size: "no known size",
} satisfies Record<PlanLack, string>;

const LACKS = ["models", "cost", "budget", "size"] as const;
const EITHER = new Intl.ListFormat("en-US", { type: "disjunction" });

/** What a thin edge in the list of plans means; null while none has one. */
export function thinEdgeNote(
	lacks: ReadonlyMap<PlanId, PlanLack>,
): string | null {
	const present = new Set(lacks.values());
	const meanings = LACKS.filter((lack) => present.has(lack));
	return meanings.length > 0
		? `Thin edge: ${EITHER.format(meanings.map((lack) => LACK_WORDS[lack]))}.`
		: null;
}

/** The most plans that are offered for comparison at one press. */
const MAX_AT_ONCE = 8;

/** The plans that lack nothing, by ID, while they are few enough to compare
 * them all; none otherwise. */
export function plansToCompare(
	plans: readonly Plan[],
	lacks: ReadonlyMap<PlanId, PlanLack>,
): PlanId[] {
	const able = plans.filter(({ id }) => !lacks.has(id)).map(({ id }) => id);
	return able.length > 1 && able.length <= MAX_AT_ONCE ? able : [];
}
