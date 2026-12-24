import * as Schema from "effect/Schema";
import { frontier, plans, samples } from "#/data";
import { REASONING_LEVELS } from "#/domain/enums";
import type { Effort, FamilyId } from "#/domain/model";
import type { Workload } from "#/domain/recommend";
import { type PlanValue, planValue } from "#/domain/value";
import { familyName } from "./families";
import { plansPriced } from "./promos";
import { knownItems, optionalValid } from "./search-schema";

// Read from the data, not view.ts, which imports this module.
const COVERED = [...new Set(plans.flatMap((p) => p.families))];

/** The models the quiz shows first: frontier ones, in the dataset's order. */
export const FRONTIER_FIT_FAMILIES: readonly FamilyId[] = Object.keys(
	frontier,
).flatMap((key) => COVERED.find((family) => family === key) ?? []);

/** Every other model some plan covers, by name, behind "More models". */
export const MORE_FIT_FAMILIES: readonly FamilyId[] = [...COVERED]
	.sort((a, b) =>
		familyName(a).localeCompare(familyName(b), "en", { numeric: true }),
	)
	.filter((family) => !FRONTIER_FIT_FAMILIES.includes(family));

/** Every model a quiz answer or a `fit` link can name. */
const FIT_FAMILIES = [...FRONTIER_FIT_FAMILIES, ...MORE_FIT_FAMILIES];

/** "Any flagship": each plan's largest frontier model. */
export const ANY_FAMILIES: readonly FamilyId[] = FRONTIER_FIT_FAMILIES.filter(
	(f) => frontier[f]?.tier === "Large",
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
const DEFAULT_FAMILY = Schema.decodeUnknownSync(Schema.Literals(FIT_FAMILIES))(
	"claude-opus-5-6",
);

/** The efforts the quiz offers: Minimal has no point on any quiz model. */
export const QUIZ_EFFORTS = REASONING_LEVELS.filter(
	(effort) => effort !== "minimal",
);

export type QuizEffort = (typeof QUIZ_EFFORTS)[number];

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
	models: knownItems<string>(FIT_FAMILIES, fitSelection),
	/** Each model's percent of the week; unset models get an equal part. */
	weights: optionalValid(Schema.Record(Schema.String, Positive)),
	unit: optionalValid(Schema.Literals(FIT_UNITS)),
	amount: optionalValid(Positive),
	effort: optionalValid(Schema.Literals(QUIZ_EFFORTS)),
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
	effort: QuizEffort;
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
