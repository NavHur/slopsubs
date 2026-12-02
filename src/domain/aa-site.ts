// Reads an AA model page's flight payload: each model's score, prices and
// release date, and the cost, tokens and time per task of those AA has run.

import { Effect, Schema } from "effect";
import { AaImportError } from "./aa-import-error";
import { firstReading, flightRecords } from "./flight";
import { roundedOrNull } from "./rounding";
import { NonNegative } from "./wire-schemas";

/** What one Intelligence Index task costs a model, at AA's prices. */
export type TaskCost = {
	costPerTaskUsd: number;
	tokensPerTask: number | null;
	secondsPerTask: number | null;
};

/** The fields read from one model record; the page carries many more. */
const SiteModel = Schema.Struct({
	slug: Schema.NonEmptyString,
	name: Schema.NonEmptyString,
	releaseDate: Schema.NonEmptyString,
	creator: Schema.Struct({
		slug: Schema.NonEmptyString,
		name: Schema.NonEmptyString,
	}),
	release: Schema.Struct({ slug: Schema.NonEmptyString }),
	effort: Schema.optional(
		Schema.NullOr(Schema.Struct({ slug: Schema.NonEmptyString })),
	),
	isReasoning: Schema.Boolean,
	intelligenceIndex: Schema.NullOr(Schema.Finite),
	price1mInputTokens: Schema.NullOr(NonNegative),
	price1mOutputTokens: Schema.NullOr(NonNegative),
	intelligenceIndexCostPerTask: Schema.optional(
		Schema.NullOr(
			Schema.Struct({ cost: Schema.Struct({ total: NonNegative }) }),
		),
	),
	intelligenceIndexOutputTokensPerTask: Schema.optional(
		Schema.NullOr(Schema.Struct({ output: Schema.Finite })),
	),
	intelligenceIndexTimePerTask: Schema.optional(Schema.NullOr(Schema.Finite)),
});
type SiteModel = typeof SiteModel.Type;

/** One model AA lists, as the catalog merge reads it. `release` is the
 * catalog's family, and `effort` the catalog's effort: AA's effort slug,
 * `none` for a model that does not reason, and `default` for a reasoning
 * model AA names no effort for. */
export type AaModel = Pick<
	SiteModel,
	| "slug"
	| "name"
	| "releaseDate"
	| "creator"
	| "intelligenceIndex"
	| "price1mInputTokens"
	| "price1mOutputTokens"
> & { release: string; effort: string };

/** What the import reads from AA's site. */
export type AaSite = {
	models: AaModel[];
	/** Task cost by AA slug, for the models AA has costed. */
	costs: Map<string, TaskCost>;
};

function taskCost(model: SiteModel): TaskCost | null {
	const cost = model.intelligenceIndexCostPerTask?.cost.total;
	if (cost === undefined) return null;
	return {
		costPerTaskUsd: Number(cost.toFixed(5)),
		tokensPerTask: roundedOrNull(
			model.intelligenceIndexOutputTokensPerTask?.output,
			0,
		),
		secondsPerTask: roundedOrNull(model.intelligenceIndexTimePerTask, 1),
	};
}

/** The catalog's effort for a record; see `AaModel`. */
function catalogEffort(model: SiteModel): string {
	if (model.effort) return model.effort.slug;
	return model.isReasoning ? "default" : "none";
}

function aaModel(model: SiteModel): AaModel {
	return {
		slug: model.slug,
		name: model.name,
		release: model.release.slug,
		effort: catalogEffort(model),
		releaseDate: model.releaseDate,
		creator: { slug: model.creator.slug, name: model.creator.name },
		intelligenceIndex: model.intelligenceIndex,
		price1mInputTokens: roundedOrNull(model.price1mInputTokens, 6),
		price1mOutputTokens: roundedOrNull(model.price1mOutputTokens, 6),
	};
}

const decodeSiteModel = Schema.decodeUnknownEffect(SiteModel);

/** Every model record on the page. Fails when the page has none. */
const pageRecords = Effect.fnUntraced(function* (flight: string) {
	const records = yield* Effect.forEach(
		yield* flightRecords(flight),
		(record) => decodeSiteModel(record),
	);
	if (!records.length)
		return yield* new AaImportError({
			message: "No model records in the page",
		});
	return records;
});

/**
 * Every model on the page, and each costed model's task cost. Fails when
 * the page lists a model twice, or when `pageRecords` rejects the page.
 */
export const readAaSite = Effect.fnUntraced(function* (flight: string) {
	const records = yield* pageRecords(flight);
	const costs = new Map<string, TaskCost>();
	const slugs = new Set<string>();
	for (const model of records) {
		if (slugs.has(model.slug))
			return yield* new AaImportError({
				message: `The page lists ${model.slug} twice`,
			});
		slugs.add(model.slug);
		const cost = taskCost(model);
		if (cost) costs.set(model.slug, cost);
	}
	return { models: records.map(aaModel), costs };
});

/** One site's model and cost, compared across pages. */
const recordKey = (site: AaSite, model: AaModel) =>
	JSON.stringify([model, site.costs.get(model.slug) ?? null]);

/**
 * Every model on any of the pages, each once. A model several pages embed must
 * read the same on all of them; a mismatch stops the import.
 */
export const joinAaSites = Effect.fnUntraced(function* (
	sites: readonly AaSite[],
) {
	const seen = new Map<string, string>();
	const joined: AaSite = { models: [], costs: new Map() };
	const listed = sites.flatMap((site) =>
		site.models.map((model) => ({ site, model })),
	);
	for (const { site, model } of listed) {
		if (!(yield* firstReading(seen, model.slug, recordKey(site, model))))
			continue;
		joined.models.push(model);
		const cost = site.costs.get(model.slug);
		if (cost) joined.costs.set(model.slug, cost);
	}
	return joined;
});
