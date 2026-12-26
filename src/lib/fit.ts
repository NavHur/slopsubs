import * as Schema from "effect/Schema";
import { samples } from "#/data";
import { REASONING_LEVELS, type ReasoningLevel } from "#/domain/enums";
import type { Effort, FamilyId } from "#/domain/model";
import type { Workload } from "#/domain/recommend";
import { type PlanValue, planValue } from "#/domain/value";
import {
	COVERED_FAMILIES,
	familyName,
	FRONTIER_FAMILIES,
	frontierTier,
	NOTABLE_FAMILIES,
} from "./families";
import { plansPriced } from "./promos";
import { knownItems, optionalValid } from "./search-schema";

/** The notable models by name, behind the quiz's "More models". */
export const MORE_FIT_FAMILIES: readonly FamilyId[] = [
	...NOTABLE_FAMILIES,
].sort((a, b) =>
	familyName(a).localeCompare(familyName(b), "en", { numeric: true }),
);

/** "Any flagship": each plan's largest frontier model. */
export const ANY_FAMILIES: readonly FamilyId[] = FRONTIER_FAMILIES.filter(
	(f) => frontierTier(f) === "Large",
);

export const FIT_UNITS = ["apiUsd", "tasks"] as const;
export type FitUnit = (typeof FIT_UNITS)[number];

/** The quiz's own effort labels: reasoning off reads "Non-reasoning". */
export function effortLabel(effort: Effort): string {
	if (effort === "none") return "Non-reasoning";
	return effort === "xhigh"
		? "X-high"
		: effort[0].toUpperCase() + effort.slice(1);
}

/** The quiz's starting amount for a week, in each unit. */
export const DEFAULT_AMOUNT = {
	apiUsd: 250,
	tasks: 50,
} satisfies Record<FitUnit, number>;

/** The model a link that names none means: Opus 5.6, or the first flagship once
 * the data drops it. */
export function defaultFamily(covered: readonly FamilyId[]): FamilyId {
	return (
		covered.find((family) => family === "claude-opus-5-6") ??
		ANY_FAMILIES.find((family) => covered.includes(family)) ??
		covered[0]
	);
}
const DEFAULT_FAMILY = defaultFamily(COVERED_FAMILIES);

const Positive = Schema.Finite.check(Schema.isGreaterThan(0));

function fitSelection(kept: string[]) {
	return kept.length ? [...new Set(kept)] : undefined;
}

/**
 * The section's inputs in the URL, one `fit` param. Each field falls back on
 * its own, so a link from an older or newer version still loads.
 */
export const FitSearchSchema = Schema.Struct({
	any: optionalValid(Schema.Boolean),
	/** Plain strings: structural sharing reads a brand as String's methods. */
	models: knownItems<string>(COVERED_FAMILIES, fitSelection),
	/** Each model's percent of the week; unset models get an equal part. */
	weights: optionalValid(Schema.Record(Schema.String, Positive)),
	unit: optionalValid(Schema.Literals(FIT_UNITS)),
	amount: optionalValid(Positive),
	effort: optionalValid(Schema.Literals(REASONING_LEVELS)),
	budget: optionalValid(Positive),
});
export type FitSearch = typeof FitSearchSchema.Type;

/** The inputs with every default filled in, as the section shows them. */
export type FitInputs = {
	any: boolean;
	models: FamilyId[];
	weights: Record<string, number>;
	unit: FitUnit;
	amount: number;
	effort: ReasoningLevel;
	budget: number | null;
};

/** Quiz drafts bypass URL decoding but still need nonempty family IDs. */
const isFamilyIds = Schema.is(
	Schema.mutable(
		Schema.Array(Schema.NonEmptyString.pipe(Schema.brand("FamilyId"))),
	),
);

export function fitInputs(fit: FitSearch | undefined): FitInputs {
	const unit = fit?.unit ?? "apiUsd";
	return {
		any: fit?.any ?? false,
		models: isFamilyIds(fit?.models) ? fit.models : [DEFAULT_FAMILY],
		weights: fit?.weights ?? {},
		unit,
		amount: fit?.amount ?? DEFAULT_AMOUNT[unit],
		effort: fit?.effort ?? "high",
		budget: fit?.budget ?? null,
	};
}

export function fitWorkload(inputs: FitInputs): Workload {
	return {
		models: inputs.any
			? { kind: "any", families: ANY_FAMILIES }
			: {
					kind: "chosen",
					weights: inputs.models.map((family) => ({
						family,
						weight: modelWeight(inputs, family),
					})),
				},
		usage:
			inputs.unit === "tasks"
				? {
						unit: "tasks",
						tasksPerWeek: inputs.amount,
						effort: inputs.effort,
					}
				: { unit: "apiUsd", apiUsdPerWeek: inputs.amount },
		monthlyBudgetUsd: inputs.budget,
	};
}

/**
 * The URL patch that toggles a model: picking one while "Any flagship" is on
 * switches to that model alone. Null when it would leave no model, since an
 * empty week has no answer.
 */
export function modelToggle(
	inputs: Pick<FitInputs, "any" | "models" | "weights">,
	family: FamilyId,
): Partial<FitSearch> | null {
	if (inputs.any) return { any: false, models: [family], weights: undefined };
	if (!inputs.models.includes(family)) {
		return { models: [...inputs.models, family] };
	}
	const models = inputs.models.filter((f) => f !== family);
	// A removed model's share leaves with it, so re-picking it starts equal.
	const { [family]: _removed, ...weights } = inputs.weights;
	return models.length > 0 ? { models, weights } : null;
}

/** A model's percent of the week: as set, or an equal part when unset. */
export function modelWeight(
	inputs: Pick<FitInputs, "models" | "weights">,
	family: FamilyId,
): number {
	return inputs.weights[family] ?? 100 / inputs.models.length;
}

/** The URL patch for a new unit: its own default amount comes with it. */
export function unitChange(unit: FitUnit): Partial<FitSearch> {
	return { unit, amount: DEFAULT_AMOUNT[unit] };
}

/** Every plan's value, worked out once with promo pricing and once without. */
const PROMO_VALUES = valuesOf(true);
const REGULAR_VALUES = valuesOf(false);

function valuesOf(promos: boolean): readonly PlanValue[] {
	return plansPriced(promos).map((plan) => planValue(plan, samples));
}

/** Every plan's value, with promo pricing or at its regular usage. */
export function planValues(promos: boolean): readonly PlanValue[] {
	return promos ? PROMO_VALUES : REGULAR_VALUES;
}
