import { Effect, Schema } from "effect";
import type { AaModel, TaskCost } from "./aa-site";
import {
	CatalogMismatch,
	checkScore,
	priceWarnings,
	type ScoreCheck,
} from "./catalog-checks";
import { EFFORTS } from "./enums";
import { type Effort, EffortSchema } from "./model";
import { roundedOrNull } from "./rounding";
import { NonNegative } from "./wire-schemas";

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
	sourceHash: Schema.optional(Schema.String),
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
	/** Points from the shipped dataset: AA scores a reviewed refresh
	 * accepted, which slopalytics may not have caught up to. Required, because
	 * leaving them out would silently stop accepting those scores. */
	acceptedPoints: readonly Pick<SlopaPoint, "family" | "effort" | "score">[];
};

type MergedCatalog = {
	models: SlopaPoint[];
	/** Disagreements that do not stop the import. */
	warnings: string[];
	/** Scored AA-only points published without cost data from either source. */
	missingCost: string[];
	/** AA models left out because no plan covers their family. */
	skipped: string[];
	/** Catalog points AA no longer lists, left out because no plan covers them. */
	unlisted: string[];
};

type EffortLabel = { label: string; order: number };

/** Efforts slopalytics has no row at yet, labelled as it labels the rest. */
const AA_ONLY_EFFORTS: readonly [Effort, EffortLabel][] = [
	["persistent", { label: "persistent", order: 70 }],
];

/** AA's site figures when it has them, keeping slopalytics' values for the
 * fields the site lacks. */
function siteCostFill(point: SlopaPoint, siteCost: TaskCost | undefined) {
	if (!siteCost) return {};
	return {
		costPerTaskUsd: siteCost.costPerTaskUsd ?? point.costPerTaskUsd,
		tokensPerTask: siteCost.tokensPerTask ?? point.tokensPerTask,
		secondsPerTask: siteCost.secondsPerTask ?? point.secondsPerTask,
	};
}

/** The id the merge writes, plus slopalytics' when it differs. */
function pointLabel(point: SlopaPoint, aa: AaModel) {
	return point.id === aa.slug
		? aa.slug
		: `${aa.slug} (slopalytics ${point.id})`;
}

/** A slopalytics point carrying AA's slug as its id, AA's score, prices and
 * release date, and AA's own cost, tokens and time when its site has them. */
const mergePoint = Effect.fnUntraced(function* (
	point: SlopaPoint,
	aa: AaModel,
	siteCosts: ReadonlyMap<string, TaskCost>,
	warnings: string[],
	scoreCheck: ScoreCheck,
) {
	const aaScore = aa.intelligenceIndex;
	const label = pointLabel(point, aa);
	yield* checkScore(label, point, aaScore, warnings, scoreCheck);
	warnings.push(...priceWarnings(label, point, aa));
	return {
		...point,
		...siteCostFill(point, siteCosts.get(aa.slug)),
		id: aa.slug,
		released: aa.releaseDate,
		score: roundedOrNull(aaScore, 2),
		inputPricePerMTokUsd: aa.price1mInputTokens,
		outputPricePerMTokUsd: aa.price1mOutputTokens,
	};
});

/** Whether `effort` is one the catalog knows. */
const isEffort = Schema.is(EffortSchema);

/** An AA-only model as a point, with AA's own cost when it has one. */
const aaOnlyPoint = Effect.fnUntraced(function* (
	aa: AaModel,
	effortOf: ReadonlyMap<Effort, EffortLabel>,
	siteCost: TaskCost | undefined,
) {
	const effort = isEffort(aa.effort) ? aa.effort : null;
	const label = effort && effortOf.get(effort);
	if (!effort || !label)
		return yield* new CatalogMismatch({
			message: `No effort label for ${aa.slug}'s ${aa.effort}`,
		});
	const name = displayName(aa.name);
	return {
		id: aa.slug,
		family: aa.release,
		name,
		variant: name,
		lab: aa.creator.slug,
		labName: aa.creator.name,
		released: aa.releaseDate,
		open: false,
		deprecated: false,
		effort,
		effortLabel: label.label,
		effortOrder: label.order,
		score: roundedOrNull(aa.intelligenceIndex, 2),
		costPerTaskUsd: null,
		tokensPerTask: null,
		secondsPerTask: null,
		...siteCost,
		inputPricePerMTokUsd: aa.price1mInputTokens,
		outputPricePerMTokUsd: aa.price1mOutputTokens,
	};
});

/** Where a model sits in the catalog: its release (our family) and effort. */
function placeKey(family: string, effort: string) {
	return `${family}@${effort}`;
}

/** AA's slug can move between releases, so index by release and effort. */
const aaByPlace = Effect.fnUntraced(function* (aaModels: readonly AaModel[]) {
	const byPlace = new Map<string, AaModel>();
	for (const aa of aaModels) {
		const key = placeKey(aa.release, aa.effort);
		const previous = byPlace.get(key);
		if (previous)
			return yield* new CatalogMismatch({
				message: `AA lists both ${previous.slug} and ${aa.slug} as ${key}`,
			});
		byPlace.set(key, aa);
	}
	return byPlace;
});

const checkSlopaPlaces = Effect.fnUntraced(function* (
	points: readonly SlopaPoint[],
) {
	const byPlace = new Map<string, SlopaPoint>();
	for (const point of points) {
		const key = placeKey(point.family, point.effort);
		const previous = byPlace.get(key);
		if (previous)
			yield* new CatalogMismatch({
				message: `Slopalytics lists both ${previous.id} and ${point.id} as ${key}`,
			});
		byPlace.set(key, point);
	}
});

/** Conflicting historical scores cannot establish acceptance. */
function indexAcceptedScores(points: MergeOptions["acceptedPoints"]) {
	const scores = new Map<string, number | null>();
	for (const point of points) {
		const place = placeKey(point.family, point.effort);
		const previous = scores.get(place);
		scores.set(
			place,
			previous === undefined || previous === point.score ? point.score : null,
		);
	}
	return scores;
}

/** The catalog points AA lists, merged, and the uncovered ones it does not.
 * A covered point AA does not list stops the merge. */
const mergeListed = Effect.fnUntraced(function* (
	aaModels: readonly AaModel[],
	slopaPoints: readonly SlopaPoint[],
	options: MergeOptions,
	warnings: string[],
) {
	const merge = yield* listedMerger(aaModels, slopaPoints, options, warnings);
	const models: SlopaPoint[] = [];
	const unlisted: string[] = [];
	const matched = new Set<string>();
	for (const point of slopaPoints) {
		const merged = yield* merge(point);
		if (merged === null) unlisted.push(point.id);
		else {
			models.push(merged.model);
			matched.add(merged.slug);
		}
	}
	return { models, unlisted, matched };
});

/** Merges one catalog point with AA's model at its place; null for an
 * uncovered point AA does not list. */
const listedMerger = Effect.fnUntraced(function* (
	aaModels: readonly AaModel[],
	slopaPoints: readonly SlopaPoint[],
	options: MergeOptions,
	warnings: string[],
) {
	const byPlace = yield* aaByPlace(aaModels);
	yield* checkSlopaPlaces(slopaPoints);
	const accepted = indexAcceptedScores(options.acceptedPoints);
	return Effect.fnUntraced(function* (point: SlopaPoint) {
		const aa = byPlace.get(placeKey(point.family, point.effort));
		if (!aa) {
			if (options.coveredFamilies.has(point.family)) yield* unlistedByAa(point);
			return null;
		}
		const check = scoreCheckFor(point, options, accepted);
		const { siteCosts } = options;
		const model = yield* mergePoint(point, aa, siteCosts, warnings, check);
		return { model, slug: aa.slug };
	});
});

function scoreCheckFor(
	{ family, effort }: SlopaPoint,
	{ coveredFamilies, allowScoreDrift = false }: MergeOptions,
	acceptedScores: ReadonlyMap<string, number | null>,
): ScoreCheck {
	return {
		allowScoreDrift,
		accepted: acceptedScores.get(placeKey(family, effort)) ?? null,
		covered: coveredFamilies.has(family),
	};
}

function unlistedByAa({ id, name, family, effort }: SlopaPoint) {
	return new CatalogMismatch({
		message: `AA has no model for ${id} (${name}): nothing at ${placeKey(family, effort)}`,
	});
}

/** The effort labels the catalog's points use, with those only AA has. */
function effortLabels(points: readonly SlopaPoint[]) {
	return new Map<Effort, EffortLabel>([
		...AA_ONLY_EFFORTS,
		...points.map((point): [Effort, EffortLabel] => [
			point.effort,
			{ label: point.effortLabel, order: point.effortOrder },
		]),
	]);
}

/** The covered AA models no catalog point matched, as points of their own. */
const aaOnly = Effect.fnUntraced(function* (
	unmatched: readonly AaModel[],
	effortOf: ReadonlyMap<Effort, EffortLabel>,
	{ coveredFamilies, siteCosts }: MergeOptions,
) {
	const shipped = unmatched.filter((aa) => coveredFamilies.has(aa.release));
	const models = yield* Effect.forEach(shipped, (aa) =>
		aaOnlyPoint(aa, effortOf, siteCosts.get(aa.slug)),
	);
	return {
		models,
		// Price-only listings have no index task to cost yet.
		missingCost: models
			.filter((m) => m.score !== null && m.costPerTaskUsd === null)
			.map((m) => m.id),
		skipped: unmatched
			.filter((aa) => !coveredFamilies.has(aa.release))
			.map((aa) => aa.slug),
	};
});

/** Merge by release and effort, taking AA's slug and published figures.
 * Uncovered numeric score gaps warn; covered gaps must pass the bounded drift check. */
export const mergeCatalog = Effect.fnUntraced(function* (
	aaModels: readonly AaModel[],
	slopaPoints: readonly SlopaPoint[],
	options: MergeOptions,
) {
	const warnings: string[] = [];
	const listed = yield* mergeListed(aaModels, slopaPoints, options, warnings);
	const added = yield* aaOnly(
		aaModels.filter((model) => !listed.matched.has(model.slug)),
		effortLabels(slopaPoints),
		options,
	);
	return {
		models: [...listed.models, ...added.models],
		warnings,
		missingCost: added.missingCost,
		skipped: added.skipped,
		unlisted: listed.unlisted,
	} satisfies MergedCatalog;
});
