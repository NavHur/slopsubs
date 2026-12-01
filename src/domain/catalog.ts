import { Data, Effect, Schema } from "effect";
import type { AaModel, TaskCost } from "./aa-site";
import { EFFORTS } from "./enums";
import type { Effort } from "./model";
import { roundedOrNull } from "./rounding";
import { NonNegative } from "./wire-schemas";

export class CatalogMismatch extends Data.TaggedError("CatalogMismatch")<{
	message: string;
}> {}

/** The wire fields the import reads from one Slopalytics bundle point. */
const SlopaWirePoint = Schema.Struct({
	id: Schema.NonEmptyString,
	family: Schema.NonEmptyString,
	name: Schema.NonEmptyString,
	variant: Schema.NonEmptyString,
	lab: Schema.NonEmptyString,
	labName: Schema.NonEmptyString,
	released: Schema.NonEmptyString,
	open: Schema.Boolean,
	deprecated: Schema.Boolean,
	effort: Schema.Literals(EFFORTS),
	effortLabel: Schema.NonEmptyString,
	effortOrder: Schema.Finite,
	intelligence: Schema.optional(Schema.NullOr(Schema.Finite)),
	cost: Schema.optional(Schema.NullOr(NonNegative)),
	tokens: Schema.optional(Schema.NullOr(Schema.Finite)),
	time: Schema.optional(Schema.NullOr(Schema.Finite)),
	inputPrice: Schema.NullOr(NonNegative),
	outputPrice: Schema.NullOr(NonNegative),
});

export const SlopalyticsDataset = Schema.Struct({
	models: Schema.Array(SlopaWirePoint),
});

export function slopaPoint(point: typeof SlopaWirePoint.Type) {
	const {
		intelligence,
		cost,
		tokens,
		time,
		inputPrice,
		outputPrice,
		...identity
	} = point;
	return {
		...identity,
		score: roundedOrNull(intelligence, 2),
		costPerTaskUsd: roundedOrNull(cost, 5),
		tokensPerTask: roundedOrNull(tokens, 0),
		secondsPerTask: roundedOrNull(time, 1),
		inputPricePerMTokUsd: inputPrice,
		outputPricePerMTokUsd: outputPrice,
	};
}
export type SlopaPoint = ReturnType<typeof slopaPoint>;

/** Two sources rounding to one decimal still agree within this. */
const SCORE_TOLERANCE = 0.06;

/** The largest score gap a published AA regrade can explain. */
const SCORE_DRIFT_LIMIT = 1.5;

/** A gap under a tenth of a cent per million tokens can't move the cost chart. */
const PRICE_TOLERANCE = 0.001;

/** Whether two prices differ by more than rounding noise. */
const priceDiffers = (ours: number | null, theirs: number | null) =>
	ours !== null && theirs !== null && Math.abs(ours - theirs) > PRICE_TOLERANCE;

/** The effort a parenthesised name ends in, e.g. "(Max, Default Fallback)". */
const EFFORT_WORDS: Record<string, Effort> = Object.fromEntries(
	EFFORTS.map((effort) => [effort, effort]),
) as Record<string, Effort>;
EFFORT_WORDS["non-reasoning"] = "none";

/** The family and effort an AA-only model belongs to, or null if unreadable. */
export function deriveModel(model: Pick<AaModel, "slug" | "name">): {
	family: string;
	effort: Effort;
} | null {
	const word = /\(([^)]+)\)\s*$/
		.exec(model.name)?.[1]
		?.split(",")[0]
		?.trim()
		.toLowerCase();
	if (!word) return null;
	const effort = EFFORT_WORDS[word];
	if (!effort) return null;
	const suffix = effort === "none" ? "non-reasoning" : effort;
	const family = model.slug.endsWith(`-${suffix}`)
		? model.slug.slice(0, -suffix.length - 1)
		: model.slug;
	return { family, effort };
}

/** AA's name without the effort it already states separately. */
function displayName(name: string): string {
	return name.replace(/\s*\([^)]*\)\s*$/, "");
}

type MergeOptions = {
	/** Families a plan covers, so an AA-only model is one that would ship. */
	coveredFamilies: ReadonlySet<string>;
	/** AA's own cost, tokens and time per task by slug. */
	siteCosts: ReadonlyMap<string, TaskCost>;
	/** Accept a score gap a published AA regrade explains, as a warning. */
	allowScoreDrift?: boolean;
	/** Scores the shipped dataset already holds, by id: AA figures a reviewed
	 * refresh accepted, which slopalytics may not have caught up to. */
	acceptedScores?: ReadonlyMap<string, number | null>;
};

type MergedCatalog = {
	models: SlopaPoint[];
	/** Disagreements that do not stop the import. */
	warnings: string[];
	/** AA-only points published without cost data from either source. */
	missingCost: string[];
	/** AA models left out because no plan covers their family. */
	skipped: string[];
	/** Catalog points AA no longer lists, left out because no plan covers them. */
	unlisted: string[];
};

type EffortLabel = { label: string; order: number };

/** Whether two scores agree within rounding. */
const scoresAgree = (a: number, b: number) =>
	Math.abs(a - b) <= SCORE_TOLERANCE;

type ScoreCheck = { allowScoreDrift: boolean; accepted: number | null };

/** The warning for a score gap the import tolerates, or null when it must
 * stop. Either gap stays within SCORE_DRIFT_LIMIT and is AA rounding to the
 * shipped score (slopalytics lags AA) or, with drift allowed, an AA regrade. */
function toleratedGap(
	id: string,
	slopaScore: number,
	aaScore: number,
	{ allowScoreDrift, accepted }: ScoreCheck,
): string | null {
	const withinDrift = Math.abs(aaScore - slopaScore) <= SCORE_DRIFT_LIMIT;
	const matchesAccepted =
		accepted !== null && roundedOrNull(aaScore, 2) === accepted;
	if (withinDrift && matchesAccepted)
		return `${id}: slopalytics still scores ${slopaScore}; keeping AA's accepted ${accepted}`;
	if (allowScoreDrift && withinDrift)
		return `${id}: AA regraded ${slopaScore} to ${aaScore}; using AA`;
	return null;
}

/** Fails when the two sources disagree on a point's Intelligence Index,
 * unless the gap is one `toleratedGap` accepts. */
const checkScore = Effect.fnUntraced(function* (
	point: SlopaPoint,
	aaScore: number | null,
	warnings: string[],
	scoreCheck: ScoreCheck,
) {
	if (point.score === null) return;
	if (aaScore === null)
		return yield* new CatalogMismatch({
			message: `${point.id}: slopalytics scores ${point.score}, AA has no index`,
		});
	if (scoresAgree(aaScore, point.score)) return;
	const warning = toleratedGap(point.id, point.score, aaScore, scoreCheck);
	if (warning === null)
		return yield* new CatalogMismatch({
			message: `${point.id}: AA index ${aaScore}, slopalytics ${point.score}`,
		});
	warnings.push(warning);
});

/** One warning per price AA and slopalytics disagree on. */
function priceWarnings(point: SlopaPoint, aa: AaModel): string[] {
	const prices: [string, number | null, number | null][] = [
		["input", point.inputPricePerMTokUsd, aa.price1mInputTokens],
		["output", point.outputPricePerMTokUsd, aa.price1mOutputTokens],
	];
	return prices
		.filter(([, ours, theirs]) => priceDiffers(ours, theirs))
		.map(
			([label, ours, theirs]) =>
				`${point.id}: ${label} $${ours}/MTok on slopalytics, $${theirs} on AA; using AA`,
		);
}

/** AA's site figures when it has them, keeping slopalytics' values for the
 * fields the site lacks. */
function siteCostFill(point: SlopaPoint, siteCost: TaskCost | undefined) {
	if (!siteCost) return {};
	return {
		costPerTaskUsd: siteCost.costPerTaskUsd,
		tokensPerTask: siteCost.tokensPerTask ?? point.tokensPerTask,
		secondsPerTask: siteCost.secondsPerTask ?? point.secondsPerTask,
	};
}

/** A slopalytics point carrying AA's score, prices and release date, and
 * AA's own cost, tokens and time when its site has them. */
const mergePoint = Effect.fnUntraced(function* (
	point: SlopaPoint,
	aa: AaModel,
	siteCosts: ReadonlyMap<string, TaskCost>,
	warnings: string[],
	scoreCheck: ScoreCheck,
) {
	const aaScore = aa.intelligenceIndex;
	yield* checkScore(point, aaScore, warnings, scoreCheck);
	warnings.push(...priceWarnings(point, aa));
	return {
		...point,
		...siteCostFill(point, siteCosts.get(point.id)),
		released: aa.releaseDate,
		score: roundedOrNull(aaScore, 2),
		inputPricePerMTokUsd: aa.price1mInputTokens,
		outputPricePerMTokUsd: aa.price1mOutputTokens,
	};
});

/** Whether a plan covers the family this slug is, or is a variant of. */
function inCoveredFamily(slug: string, covered: ReadonlySet<string>): boolean {
	return (
		covered.has(slug) || [...covered].some((f) => slug.startsWith(`${f}-`))
	);
}

/** An AA-only model as a point, with AA's own cost when it has one. */
const aaOnlyPoint = Effect.fnUntraced(function* (
	aa: AaModel,
	derived: { family: string; effort: Effort },
	effortOf: ReadonlyMap<Effort, EffortLabel>,
	siteCost: TaskCost | undefined,
) {
	const effort = effortOf.get(derived.effort);
	if (!effort)
		return yield* new CatalogMismatch({
			message: `No effort label for ${aa.slug}'s ${derived.effort}`,
		});
	const name = displayName(aa.name);
	return {
		id: aa.slug,
		family: derived.family,
		name,
		variant: name,
		lab: aa.creator.slug,
		labName: aa.creator.name,
		released: aa.releaseDate,
		open: false,
		deprecated: false,
		effort: derived.effort,
		effortLabel: effort.label,
		effortOrder: effort.order,
		score: roundedOrNull(aa.intelligenceIndex, 2),
		costPerTaskUsd: null,
		tokensPerTask: null,
		secondsPerTask: null,
		...siteCost,
		inputPricePerMTokUsd: aa.price1mInputTokens,
		outputPricePerMTokUsd: aa.price1mOutputTokens,
	};
});

/**
 * The point for an AA-only model, or null when no plan covers its family.
 * A covered family's model with no readable effort stops the import.
 */
const aaOnlyModel = Effect.fnUntraced(function* (
	aa: AaModel,
	{ coveredFamilies, siteCosts }: MergeOptions,
	effortOf: ReadonlyMap<Effort, EffortLabel>,
) {
	const derived = deriveModel(aa);
	if (!derived) {
		if (inCoveredFamily(aa.slug, coveredFamilies))
			return yield* new CatalogMismatch({
				message: `AA's ${aa.slug} (${aa.name}) is in a family a plan covers, but cannot read an effort from its name`,
			});
		return null;
	}
	return coveredFamilies.has(derived.family)
		? yield* aaOnlyPoint(aa, derived, effortOf, siteCosts.get(aa.slug))
		: null;
});

/** The catalog points AA lists, merged, and the uncovered ones it does not.
 * A covered point AA does not list stops the merge. */
const mergeListed = Effect.fnUntraced(function* (
	aaModels: readonly AaModel[],
	slopaPoints: readonly SlopaPoint[],
	{
		coveredFamilies,
		siteCosts,
		allowScoreDrift = false,
		acceptedScores = new Map(),
	}: MergeOptions,
	warnings: string[],
) {
	const aaById = new Map(aaModels.map((model) => [model.slug, model]));
	const models: SlopaPoint[] = [];
	const unlisted: string[] = [];
	for (const point of slopaPoints) {
		const aa = aaById.get(point.id);
		if (aa)
			models.push(
				yield* mergePoint(point, aa, siteCosts, warnings, {
					allowScoreDrift,
					accepted: acceptedScores.get(point.id) ?? null,
				}),
			);
		else if (coveredFamilies.has(point.family))
			return yield* new CatalogMismatch({
				message: `AA has no model for ${point.id} (${point.name})`,
			});
		else unlisted.push(point.id);
	}
	return { models, unlisted };
});

/**
 * Artificial Analysis wins on scores, prices, release dates, and the cost,
 * tokens and time per task its website publishes; slopalytics supplies the
 * catalog and fills the points the website doesn't cover. A score
 * disagreement is an error, since it means one side changed its benchmark,
 * unless AA's score rounds to the one the shipped data already holds, or the
 * caller allows a bounded regrade (`allowScoreDrift`). A
 * price disagreement is only a warning: AA's list price is what we plot, but
 * a promo can explain the gap. A catalog point AA does not list stops the
 * merge when a plan covers its family, and is left out otherwise.
 */
export const mergeCatalog = Effect.fnUntraced(function* (
	aaModels: readonly AaModel[],
	slopaPoints: readonly SlopaPoint[],
	options: MergeOptions,
) {
	const warnings: string[] = [];
	const missingCost: string[] = [];
	const skipped: string[] = [];
	const { models, unlisted } = yield* mergeListed(
		aaModels,
		slopaPoints,
		options,
		warnings,
	);

	const effortOf = new Map(
		slopaPoints.map((point) => [
			point.effort,
			{ label: point.effortLabel, order: point.effortOrder },
		]),
	);
	const known = new Set(slopaPoints.map((point) => point.id));
	for (const aa of aaModels.filter((model) => !known.has(model.slug))) {
		const added = yield* aaOnlyModel(aa, options, effortOf);
		if (!added) {
			skipped.push(aa.slug);
			continue;
		}
		models.push(added);
		if (added.costPerTaskUsd === null) missingCost.push(aa.slug);
	}

	return {
		models,
		warnings,
		missingCost,
		skipped,
		unlisted,
	} satisfies MergedCatalog;
});
