// Reads AA's eval-page token counts per task and reconciles them with
// the index output tokens on model pages.

import { Effect, Schema } from "effect";
import { AA_EVAL_INDEX } from "./aa-eval-index";
import type { ModelReading } from "./aa-evals";
import { AaImportError } from "./aa-import-error";
import { AA_EVAL_IDS } from "./enums";
import type { AaEvalId } from "./eval-units";
import { firstReading, objectAt, stringLiteralEnd } from "./flight";
import { NonNegative } from "./wire-schemas";

/** How far apart the weighted tokens and the index's output tokens may be,
 * relative to the index's, before the weights or task counts are taken to be
 * wrong. AA rounds the index's figure. */
const TOKEN_SUM_TOLERANCE = 1e-3;

/** Track enclosing objects so sibling fields can appear in any order. */
function* listOwners(flight: string) {
	const objects: number[] = [];
	for (let i = 0; i < flight.length; i++) {
		switch (flight[i]) {
			case "{":
				objects.push(i);
				break;
			case "}":
				objects.pop();
				break;
			case '"': {
				if (flight.startsWith('"initialModels":[', i))
					yield objects[objects.length - 1];
				i = stringLiteralEnd(flight, i);
				break;
			}
			default:
				break;
		}
	}
}

/** A model's tokens per task for each eval its records have counts for. */
export type EvalTokens = Map<AaEvalId, number>;

/** An eval page's record: a model and its token counts for the page's eval. */
const EvalPageRecord = Schema.Struct({
	id: Schema.NonEmptyString,
	slug: Schema.NonEmptyString,
	tokenCounts: Schema.optional(
		Schema.NullOr(
			Schema.Struct({
				answerTokens: Schema.optional(Schema.NullOr(NonNegative)),
				reasoningTokens: Schema.optional(Schema.NullOr(NonNegative)),
			}),
		),
	),
});
const decodeEvalPageRecords = Schema.decodeUnknownEffect(
	Schema.Array(EvalPageRecord),
);
type TokenCounts = (typeof EvalPageRecord.Type)["tokenCounts"];

/** Tokens per task for the eval; null when the record has no counts for it. */
function evalTokens(evalId: AaEvalId, counts: TokenCounts): number | null {
	const answer = counts?.answerTokens ?? null;
	const reasoning = counts?.reasoningTokens ?? null;
	if (answer === null || reasoning === null) return null;
	return (answer + reasoning) / AA_EVAL_INDEX[evalId].tasks;
}

const isText = Schema.is(Schema.String);

function listLabel({ slug }: { slug?: unknown }) {
	return isText(slug) ? slug : "unlabeled";
}

/** The list labeled with this eval, or the sole unlabeled list on a
 * single-eval page. Fails unless exactly one matches. */
const modelList = Effect.fnUntraced(function* (
	evalId: AaEvalId,
	flight: string,
) {
	const lists = yield* Effect.forEach(listOwners(flight), (start) =>
		objectAt(flight, start),
	);
	const found = lists.filter(
		({ slug }) => slug === evalId || (slug === undefined && lists.length === 1),
	);
	if (found.length !== 1) {
		const labels = lists.map(listLabel);
		return yield* new AaImportError({
			message: `AA's ${AA_EVAL_INDEX[evalId].page} page has ${found.length} model lists for ${evalId} (lists: ${labels.join(", ") || "none"})`,
		});
	}
	return found[0].initialModels;
});

type Readings = { slugs: Map<string, string>; ids: Map<string, string> };

/** Whether the page lists the record's id for the first time. */
const firstListing = Effect.fnUntraced(function* (
	seen: Readings,
	{ id, slug, tokenCounts }: typeof EvalPageRecord.Type,
) {
	const counts = [tokenCounts?.answerTokens, tokenCounts?.reasoningTokens];
	yield* firstReading(seen.slugs, slug, JSON.stringify([id, ...counts]));
	return yield* firstReading(seen.ids, id, JSON.stringify(counts));
});

/** Tokens per task on the eval's page, by record id. A record the page lists
 * twice must count the same both times. */
const pageTokens = Effect.fnUntraced(function* (
	evalId: AaEvalId,
	flight: string,
) {
	const seen: Readings = { slugs: new Map(), ids: new Map() };
	const byRecord = new Map<string, number>();
	const records = yield* decodeEvalPageRecords(
		yield* modelList(evalId, flight),
	);
	for (const record of records) {
		const first = yield* firstListing(seen, record);
		const perTask = evalTokens(evalId, record.tokenCounts);
		if (first && perTask !== null) byRecord.set(record.id, perTask);
	}
	return byRecord;
});

/** Tokens per task for each model the eval pages chart, by record id, each
 * eval's from its own page. */
export const tokensByRecord = Effect.fnUntraced(function* (
	evalFlights: ReadonlyMap<AaEvalId, string>,
) {
	const byRecord = new Map<string, EvalTokens>();
	for (const [evalId, flight] of evalFlights)
		for (const [id, perTask] of yield* pageTokens(evalId, flight))
			byRecord.set(id, (byRecord.get(id) ?? new Map()).set(evalId, perTask));
	return byRecord;
});

/** Reconciles all nine eval counts with the index output tokens, failing
 * on disagreement. Returns whether a positive total was reconciled. */
export const checkTokenWeights = Effect.fnUntraced(function* (
	model: ModelReading,
	tokens: EvalTokens | undefined,
) {
	if (model.indexOutputTokens === null || tokens?.size !== AA_EVAL_IDS.length)
		return false;
	let weighted = 0;
	for (const [evalId, perTask] of tokens)
		weighted += perTask * AA_EVAL_INDEX[evalId].weight;
	if (
		Math.abs(weighted - model.indexOutputTokens) >
		model.indexOutputTokens * TOKEN_SUM_TOLERANCE
	)
		return yield* new AaImportError({
			message: `The weighted tokens per task for ${model.slug} add up to ${Math.round(weighted)}, but AA's index output tokens are ${Math.round(model.indexOutputTokens)}`,
		});
	return model.indexOutputTokens > 0;
});
