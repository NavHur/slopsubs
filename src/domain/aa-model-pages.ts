// Reads AA's model pages for both importers: each model record once, decoded
// by one schema, and filed under the catalog family and effort it fills.

import { Effect, Schema } from "effect";
import { AaImportError } from "./aa-import-error";
import { firstReading, flightFromHtml, flightRecords } from "./flight";
import { NonNegative } from "./wire-schemas";

const Score = Schema.optional(Schema.NullOr(Schema.Finite));

/** The fields either importer reads from one model record; the page carries
 * many more. */
const AaRecordSchema = Schema.Struct({
	id: Schema.NonEmptyString,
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
			Schema.Struct({
				cost: Schema.Struct({ total: NonNegative }),
				evaluations: Schema.Array(
					Schema.Struct({
						slug: Schema.String,
						weightedCostPerTask: NonNegative,
					}),
				),
			}),
		),
	),
	intelligenceIndexOutputTokensPerTask: Schema.optional(
		Schema.NullOr(Schema.Struct({ output: NonNegative })),
	),
	intelligenceIndexTimePerTask: Schema.optional(Schema.NullOr(NonNegative)),
	briefcaseBreakdown: Schema.optional(
		Schema.NullOr(
			Schema.Struct({ overall: Schema.Struct({ elo: Schema.Finite }) }),
		),
	),
	automationbenchPartialScore: Score,
	terminalBench41: Score,
	frontiercode20: Score,
	omniscience: Score,
	gdpPdfAllPass: Score,
	hleDiamond: Score,
	frontierphysics: Score,
	terminalBenchScience: Score,
});
export type AaRecord = typeof AaRecordSchema.Type;

const decodeAaRecord = Schema.decodeUnknownEffect(AaRecordSchema);

/** A place in the catalog: a family (AA's release) at one effort. */
export type CatalogPlace = { family: string; effort: string };

/** An AA record and the catalog place it fills. */
export type PlacedRecord = CatalogPlace & { record: AaRecord };

/** Every model record on one page. Fails when the page has none. */
const pageRecords = Effect.fnUntraced(function* (html: string) {
	const records = yield* flightRecords(yield* flightFromHtml(html));
	if (!records.length)
		return yield* new AaImportError({
			message: "No model records in the page",
		});
	return yield* Effect.forEach(records, (record) => decodeAaRecord(record));
});

/** The record as `joinPages` compares it across pages: the whole record, with
 * its weighted cost entries in a fixed order. */
function recordReading(record: AaRecord): string {
	const cost = record.intelligenceIndexCostPerTask;
	if (!cost) return JSON.stringify(record);
	const evaluations = cost.evaluations.map((entry) => JSON.stringify(entry));
	evaluations.sort();
	return JSON.stringify({
		...record,
		intelligenceIndexCostPerTask: {
			...cost,
			evaluations,
		},
	});
}

/** Each model once, in page order. A model several pages embed must read the
 * same on all of them. */
const joinPages = Effect.fnUntraced(function* (
	pages: readonly (readonly AaRecord[])[],
) {
	const seen = new Map<string, string>();
	const joined: AaRecord[] = [];
	for (const record of pages.flat()) {
		if (yield* firstReading(seen, record.slug, recordReading(record)))
			joined.push(record);
	}
	return joined;
});

/** The effort that marks a model that does not reason. */
const NO_REASONING = "none";

/** Fallback when an unnamed reasoning record cannot fill a sole reasoning place. */
const DEFAULT_EFFORT = "default";

/** Each family's reasoning efforts in the catalog. */
function reasoningEffortsByFamily(catalog: readonly CatalogPlace[]) {
	const efforts = new Map<string, Set<string>>();
	for (const { family, effort } of catalog) {
		if (effort === NO_REASONING) continue;
		efforts.set(family, (efforts.get(family) ?? new Set()).add(effort));
	}
	return efforts;
}

/** How many reasoning records each family has on the pages. */
function reasoningRecordCounts(records: readonly AaRecord[]) {
	const counts = new Map<string, number>();
	for (const { release, isReasoning } of records) {
		if (isReasoning)
			counts.set(release.slug, (counts.get(release.slug) ?? 0) + 1);
	}
	return counts;
}

type Placement = {
	reasoningEfforts: ReadonlyMap<string, ReadonlySet<string>>;
	reasoningRecords: ReadonlyMap<string, number>;
};

/**
 * The catalog effort a record fills. A named effort is its own, and a model
 * that does not reason fills `none`. A reasoning model AA names no effort for
 * fills its family's one reasoning place when it is the family's only
 * reasoning record and the catalog has exactly one reasoning place for it:
 * both then describe the same model. Otherwise it fills `default`.
 */
function catalogEffort(record: AaRecord, placement: Placement): string {
	if (record.effort) return record.effort.slug;
	if (!record.isReasoning) return NO_REASONING;
	const family = record.release.slug;
	const efforts = placement.reasoningEfforts.get(family);
	const [sole, ...others] = efforts ?? [];
	const onlyRecord = placement.reasoningRecords.get(family) === 1;
	return onlyRecord && sole !== undefined && !others.length
		? sole
		: DEFAULT_EFFORT;
}

/**
 * Every model record on AA's model pages, each once, filed under its release
 * (the catalog's family) and the catalog effort it fills; see
 * `catalogEffort`. `catalog` is the places the catalog already lists.
 *
 * Fails when a page has no model records, when a record does not decode, or
 * when two pages read one model differently.
 */
export const readAaModelPages = Effect.fnUntraced(function* (
	pages: readonly string[],
	catalog: readonly CatalogPlace[],
) {
	const records = yield* joinPages(yield* Effect.forEach(pages, pageRecords));
	const placement: Placement = {
		reasoningEfforts: reasoningEffortsByFamily(catalog),
		reasoningRecords: reasoningRecordCounts(records),
	};
	return records.map((record): PlacedRecord => ({
		family: record.release.slug,
		effort: catalogEffort(record, placement),
		record,
	}));
});
