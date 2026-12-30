import * as Schema from "effect/Schema";
import { plans, samples } from "#/data";
import { REASONING_LEVELS, type ReasoningLevel } from "#/domain/enums";
import type { FamilyId } from "#/domain/model";
import type { Workload } from "#/domain/recommend";
import { type PlanValue, planValue } from "#/domain/value";
import type { ModelChoice } from "#/domain/week-price";
import {
	COVERED_FAMILIES,
	familyName,
	FRONTIER_FAMILIES,
	frontierTier,
	goesBy,
	NOTABLE_FAMILIES,
} from "./families";
import { ENTRY_RANGE } from "./numberEntry";
import { plansPriced } from "./promos";
import { knownItems, knownSelection, optionalValid } from "./search-schema";
import { sameMembers, toggled } from "./selections";

/** The notable models by name, behind "More models". */
export const MORE_FIT_FAMILIES: readonly FamilyId[] = [
	...NOTABLE_FAMILIES,
].sort((a, b) =>
	familyName(a).localeCompare(familyName(b), "en", { numeric: true }),
);

/** The notable models that go by some words, or all of them without any. The
 * frontier ones are listed above the field already. */
export function modelsFound(words: string): readonly FamilyId[] {
	return words.trim() === ""
		? MORE_FIT_FAMILIES
		: MORE_FIT_FAMILIES.filter((family) => goesBy(family, words));
}

/** The flagships: the largest frontier models, which the page opens on. */
export const ANY_FAMILIES: readonly FamilyId[] = FRONTIER_FAMILIES.filter(
	(f) => frontierTier(f) === "Large",
);

const FIT_UNITS = ["apiUsd", "tasks"] as const;
export type FitUnit = (typeof FIT_UNITS)[number];

/** The amount a link that names none means, in each unit. */
export const DEFAULT_AMOUNT = {
	apiUsd: 250,
	tasks: 50,
} satisfies Record<FitUnit, number>;

const PLAN_IDS: readonly string[] = plans.map((plan) => plan.id);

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

const EntryNumber = Schema.Finite.check(Schema.isBetween(ENTRY_RANGE));

function fitSelection(kept: string[]) {
	return kept.length ? [...new Set(kept)] : undefined;
}

/**
 * The section's inputs in the URL, one `fit` param. Each field falls back on
 * its own, so a link from an older or newer version still loads.
 */
export const FitSearchSchema = Schema.Struct({
	/** The models, any one of which may run the whole week. It goes before
	 * `any` and `models`, which links had first.
	 * Plain strings: structural sharing reads a brand as String's methods. */
	among: knownSelection<string>(COVERED_FAMILIES),
	/** The same with every flagship, whichever ones the data has. */
	any: optionalValid(Schema.Boolean),
	/** The models that share the week. */
	models: knownItems<string>(COVERED_FAMILIES, fitSelection),
	/** Each one's percent of the week; unset models get an equal part. */
	weights: optionalValid(Schema.Record(Schema.String, EntryNumber)),
	unit: optionalValid(Schema.Literals(FIT_UNITS)),
	amount: optionalValid(EntryNumber),
	effort: optionalValid(Schema.Literals(REASONING_LEVELS)),
	budget: optionalValid(EntryNumber),
	/** The plan the visitor pays for already. */
	have: optionalValid(Schema.Literals(PLAN_IDS)),
});
export type FitSearch = typeof FitSearchSchema.Type;

/** The example week the page opens on. A link that carries a `fit` param gets
 * fitInputs' defaults for what it leaves out, not these. */
export const OPENING_FIT: FitSearch = {
	any: true,
	unit: "apiUsd",
	amount: 250,
};

/** The inputs with every default filled in, as the question shows them. */
export type FitInputs = {
	/** The picked models: none once the visitor drops the last one. */
	models: FamilyId[];
	/** Whether they share the week by weight. If not, each plan runs all of it
	 * on the one that it holds most of. */
	split: boolean;
	weights: Record<string, number>;
	unit: FitUnit;
	amount: number;
	effort: ReasoningLevel;
	budget: number | null;
	/** The id of the plan the visitor pays for already. */
	have: string | null;
};

/** The page's own edits bypass URL decoding but still need nonempty family IDs. */
const isFamilyIds = Schema.is(
	Schema.mutable(
		Schema.Array(Schema.NonEmptyString.pipe(Schema.brand("FamilyId"))),
	),
);

/** The models a link names, and whether they share the week. */
function linkedModels(
	fit: FitSearch | undefined,
): Pick<FitInputs, "models" | "split"> {
	if (isFamilyIds(fit?.among)) return { models: fit.among, split: false };
	if (fit?.any) return { models: [...ANY_FAMILIES], split: false };
	const models = isFamilyIds(fit?.models) ? fit.models : [DEFAULT_FAMILY];
	return { models, split: models.length > 1 };
}

export function fitInputs(fit: FitSearch | undefined): FitInputs {
	const unit = fit?.unit ?? "apiUsd";
	return {
		...linkedModels(fit),
		weights: fit?.weights ?? {},
		unit,
		amount: fit?.amount ?? DEFAULT_AMOUNT[unit],
		effort: fit?.effort ?? "high",
		budget: fit?.budget ?? null,
		have: fit?.have ?? null,
	};
}

/** Whether each plan runs the week on one of several models, whichever it
 * holds most of. */
export function runsOnAny({
	models,
	split,
}: Pick<FitInputs, "models" | "split">): boolean {
	return !split && models.length > 1;
}

function modelChoice(inputs: FitInputs): ModelChoice {
	const { models } = inputs;
	if (runsOnAny(inputs) || models.length === 0)
		return { kind: "any", families: models };
	return {
		kind: "chosen",
		weights: models.map((family) => ({
			family,
			weight: modelWeight(inputs, family),
		})),
	};
}

export function fitWorkload(inputs: FitInputs): Workload {
	return {
		models: modelChoice(inputs),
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
 * The URL patch that puts these models in the week, any one of which may run
 * all of it. The flagships are written as `any`, so that the link follows them
 * when the data changes.
 */
export function modelsPatch(models: readonly FamilyId[]): Partial<FitSearch> {
	const unset = { models: undefined, weights: undefined };
	if (sameMembers(models, ANY_FAMILIES))
		return { ...unset, any: true, among: undefined };
	const picked = new Set(models);
	const among = COVERED_FAMILIES.filter((family) => picked.has(family));
	return { ...unset, any: undefined, among };
}

/** The URL patch that picks a model, or drops it. A dropped model's share
 * leaves with it, so picking it again starts with an equal part. */
export function modelToggled(
	{ models, split, weights }: Pick<FitInputs, "models" | "split" | "weights">,
	family: FamilyId,
): Partial<FitSearch> {
	const picked = toggled(models, family);
	if (!split || picked.length < 2) return modelsPatch(picked);
	const { [family]: _dropped, ...shares } = weights;
	return { models: picked, weights: shares };
}

/** The URL patch that has these models share the week, in equal parts. */
export function sharedPatch(models: FamilyId[]): Partial<FitSearch> {
	return { any: undefined, among: undefined, models, weights: undefined };
}

/** A model's percent of the week: as set, or an equal part when unset. */
export function modelWeight(
	inputs: Pick<FitInputs, "models" | "weights">,
	family: FamilyId,
): number {
	return inputs.weights[family] ?? 100 / inputs.models.length;
}

/** Each picked model's part of the week, its weight scaled so that all of them
 * add up to 1, and the total that they are scaled from. */
export function scaledShares(inputs: Pick<FitInputs, "models" | "weights">) {
	const weights = inputs.models.map(
		(family) => [family, modelWeight(inputs, family)] as const,
	);
	const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
	const shares = new Map(
		weights.map(([family, weight]) => [family, weight / total]),
	);
	return { total, shares };
}

/** The weights with one model's share set, or cleared back to its equal part. */
export function shareSet(
	weights: Record<string, number>,
	family: FamilyId,
	share: number | null,
): Record<string, number> {
	const { [family]: _cleared, ...others } = weights;
	return share === null ? others : { ...others, [family]: share };
}

/** Every plan's value, worked out once with usage promotions and once without. */
const PROMO_VALUES = valuesOf(true);
const REGULAR_VALUES = valuesOf(false);

function valuesOf(promos: boolean): readonly PlanValue[] {
	return plansPriced(promos).map((plan) => planValue(plan, samples));
}

/** Every plan's value, with its usage promotions or at its regular usage. */
export function planValues(promos: boolean): readonly PlanValue[] {
	return promos ? PROMO_VALUES : REGULAR_VALUES;
}
