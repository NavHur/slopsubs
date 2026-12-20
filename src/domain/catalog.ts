import { Data, Effect, Schema } from "effect";
import type { AaModel, TaskCost } from "./aa-site";
import { EFFORTS } from "./enums";
import { Effort as EffortSchema, type Effort } from "./model";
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

/** Two sources rounding to one decimal still agree within this. */
const SCORE_TOLERANCE = 0.06;

/** The largest score gap a published AA regrade can explain. */
const SCORE_DRIFT_LIMIT = 1.5;

/** A gap under a tenth of a cent per million tokens can't move the cost chart. */
const PRICE_TOLERANCE = 0.001;

/** Whether two prices differ by more than rounding noise. */
const priceDiffers = (ours: number | null, theirs: number | null) =>
	ours !== null && theirs !== null && Math.abs(ours - theirs) > PRICE_TOLERANCE;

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
const AA_ONLY_EFFORTS: ReadonlyArray<[Effort, EffortLabel]> = [
	["persistent", { label: "persistent", order: 70 }],
];

/** Whether two scores agree within rounding. */
const scoresAgree = (a: number, b: number) =>
	Math.abs(a - b) <= SCORE_TOLERANCE;

type ScoreCheck = {
	allowScoreDrift: boolean;
	accepted: number | null;
	/** Whether a plan covers the point, so its score reaches the site. */
	covered: boolean;
};

/** The warning for a score gap the import tolerates, or null when it must
 * stop. A point no plan covers never reaches the site, so any gap is only a
 * warning. Otherwise the gap stays within SCORE_DRIFT_LIMIT and is AA rounding
 * to the shipped score (slopalytics lags AA) or, with drift allowed, an AA
 * regrade. */
function toleratedGap(
	id: string,
	slopaScore: number,
	aaScore: number,
	{ allowScoreDrift, accepted, covered }: ScoreCheck,
): string | null {
	if (!covered)
		return `${id}: AA index ${aaScore}, slopalytics ${slopaScore}; no plan covers it, so using AA`;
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
	label: string,
	point: SlopaPoint,
	aaScore: number | null,
	warnings: string[],
	scoreCheck: ScoreCheck,
) {
	if (point.score === null) return;
	if (aaScore === null)
		return yield* new CatalogMismatch({
			message: `${label}: slopalytics scores ${point.score}, AA has no index`,
		});
	if (scoresAgree(aaScore, point.score)) return;
	const warning = toleratedGap(label, point.score, aaScore, scoreCheck);
	if (warning === null)
		return yield* new CatalogMismatch({
			message: `${label}: AA index ${aaScore}, slopalytics ${point.score}`,
		});
	warnings.push(warning);
});

/** One warning per price AA and slopalytics disagree on. */
function priceWarnings(
	label: string,
	point: SlopaPoint,
	aa: AaModel,
): string[] {
	const prices: [string, number | null, number | null][] = [
		["input", point.inputPricePerMTokUsd, aa.price1mInputTokens],
		["output", point.outputPricePerMTokUsd, aa.price1mOutputTokens],
	];
	return prices
		.filter(([, ours, theirs]) => priceDiffers(ours, theirs))
		.map(
			([field, ours, theirs]) =>
				`${label}: ${field} $${ours}/MTok on slopalytics, $${theirs} on AA; using AA`,
		);
}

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
const pointLabel = (point: SlopaPoint, aa: AaModel) =>
	point.id === aa.slug ? aa.slug : `${aa.slug} (slopalytics ${point.id})`;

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
const placeKey = (family: string, effort: string) => `${family}@${effort}`;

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
			return yield* new CatalogMismatch({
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
	{
		coveredFamilies,
		siteCosts,
		allowScoreDrift = false,
		acceptedPoints,
	}: MergeOptions,
	warnings: string[],
) {
	const byPlace = yield* aaByPlace(aaModels);
	yield* checkSlopaPlaces(slopaPoints);
	const acceptedScores = indexAcceptedScores(acceptedPoints);
	const models: SlopaPoint[] = [];
	const unlisted: string[] = [];
	const matched = new Set<string>();
	for (const point of slopaPoints) {
		const place = placeKey(point.family, point.effort);
		const aa = byPlace.get(place);
		if (aa) {
			matched.add(aa.slug);
			models.push(
				yield* mergePoint(point, aa, siteCosts, warnings, {
					allowScoreDrift,
					accepted: acceptedScores.get(place) ?? null,
					covered: coveredFamilies.has(point.family),
				}),
			);
		} else if (coveredFamilies.has(point.family))
			return yield* new CatalogMismatch({
				message: `AA has no model for ${point.id} (${point.name}): nothing at ${place}`,
			});
		else unlisted.push(point.id);
	}
	return { models, unlisted, matched };
});

/** Merge by release and effort, taking AA's slug and published figures.
 * Uncovered numeric score gaps warn; covered gaps must pass the bounded drift check. */
export const mergeCatalog = Effect.fnUntraced(function* (
	aaModels: readonly AaModel[],
	slopaPoints: readonly SlopaPoint[],
	options: MergeOptions,
) {
	const warnings: string[] = [];
	const missingCost: string[] = [];
	const skipped: string[] = [];
	const { models, unlisted, matched } = yield* mergeListed(
		aaModels,
		slopaPoints,
		options,
		warnings,
	);

	const effortOf = new Map<Effort, EffortLabel>([
		...AA_ONLY_EFFORTS,
		...slopaPoints.map((point): [Effort, EffortLabel] => [
			point.effort,
			{ label: point.effortLabel, order: point.effortOrder },
		]),
	]);
	for (const aa of aaModels.filter((model) => !matched.has(model.slug))) {
		if (!options.coveredFamilies.has(aa.release)) {
			skipped.push(aa.slug);
			continue;
		}
		const added = yield* aaOnlyPoint(
			aa,
			effortOf,
			options.siteCosts.get(aa.slug),
		);
		models.push(added);
		// Price-only listings have no index task to cost yet.
		if (added.score !== null && added.costPerTaskUsd === null)
			missingCost.push(aa.slug);
	}

	return {
		models,
		warnings,
		missingCost,
		skipped,
		unlisted,
	} satisfies MergedCatalog;
});
