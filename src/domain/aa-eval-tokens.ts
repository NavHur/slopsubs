// Reads tokens per task from AA's eval pages, whose embedded model lists carry
// each model's token counts for the page's eval, and checks them against the
// model pages.

import { Effect, Schema } from "effect";
import { AA_EVAL_INDEX } from "./aa-eval-index";
import type { ModelReading } from "./aa-evals";
import { AaImportError } from "./aa-import-error";
import { AA_EVAL_IDS } from "./enums";
import type { AaEvalId } from "./eval-units";
import { firstReading, flightRecords, valueEnd } from "./flight";
import { NonNegative } from "./wire-schemas";

/** How far apart the weighted tokens and the index's output tokens may be,
 * relative to the index's, before the weights or task counts are taken to be
 * wrong. AA rounds the index's figure. */
const TOKEN_SUM_TOLERANCE = 1e-3;

/** A model list on an eval page, labeled with its eval's slug when the page
 * charts more than one eval (`critpt-v2` charts `critpt-v2-hard` too). */
const MODEL_LIST_PATTERN = /(?:"slug":"([^"]+)",)?"initialModels":\[/g;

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
const decodeEvalPageRecord = Schema.decodeUnknownEffect(EvalPageRecord);
type TokenCounts = (typeof EvalPageRecord.Type)["tokenCounts"];

/** Tokens per task for the eval; null when the record has no counts for it. */
function evalTokens(evalId: AaEvalId, counts: TokenCounts): number | null {
	if (typeof counts?.answerTokens !== "number") return null;
	if (typeof counts.reasoningTokens !== "number") return null;
	return (
		(counts.answerTokens + counts.reasoningTokens) / AA_EVAL_INDEX[evalId].tasks
	);
}

/** The text of the page's model list for `evalId`: the one labeled with it,
 * else the page's one unlabeled list. Fails unless exactly one matches. */
const modelList = Effect.fnUntraced(function* (
	evalId: AaEvalId,
	flight: string,
) {
	const lists = [...flight.matchAll(MODEL_LIST_PATTERN)];
	const labeled = lists.filter(([, label]) => label === evalId);
	const unlabeled = lists.filter(([, label]) => label === undefined);
	const found = labeled.length ? labeled : unlabeled;
	if (found.length !== 1) {
		const labels = lists.map(([, label]) => label ?? "unlabeled");
		return yield* new AaImportError({
			message: `AA's ${AA_EVAL_INDEX[evalId].page} page has ${found.length} model lists for ${evalId} (lists: ${labels.join(", ") || "none"})`,
		});
	}
	const [list] = found;
	const open = list.index + list[0].length - 1;
	return flight.slice(open, yield* valueEnd(flight, open));
});

/** Tokens per task on the eval's page, by record id. A record the page lists
 * twice must count the same both times. */
const pageTokens = Effect.fnUntraced(function* (
	evalId: AaEvalId,
	flight: string,
) {
	const seen = new Map<string, string>();
	const byRecord = new Map<string, number>();
	for (const raw of yield* flightRecords(yield* modelList(evalId, flight))) {
		const { id, slug, tokenCounts } = yield* decodeEvalPageRecord(raw);
		const counts = [tokenCounts?.answerTokens, tokenCounts?.reasoningTokens];
		const perTask = evalTokens(evalId, tokenCounts);
		if (
			(yield* firstReading(seen, slug, JSON.stringify(counts))) &&
			perTask !== null
		)
			byRecord.set(id, perTask);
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

/** Fails unless the eval weights and task counts turn the model's token counts
 * into the output tokens per task AA's index reports. A model without counts
 * for every eval cannot be checked. */
export const checkTokenWeights = Effect.fnUntraced(function* (
	model: ModelReading,
	tokens: EvalTokens,
) {
	if (model.indexOutputTokens === null || tokens.size < AA_EVAL_IDS.length)
		return;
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
});
