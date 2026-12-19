// Extracts benchmark scores, prices, release dates and per-task figures
// from AA's model records.

import type { AaRecord, PlacedRecord } from "./aa-model-pages";
import { roundedOrNull } from "./rounding";

/** What one Intelligence Index task costs a model, at AA's prices. */
export type TaskCost = {
	costPerTaskUsd: number | null;
	tokensPerTask: number | null;
	secondsPerTask: number | null;
};

/** One model AA lists, as the catalog merge reads it. `release` is the
 * catalog's family, and `effort` the catalog effort the record fills; see
 * `readAaModelPages`. */
export type AaModel = Pick<
	AaRecord,
	| "slug"
	| "name"
	| "creator"
	| "releaseDate"
	| "intelligenceIndex"
	| "price1mInputTokens"
	| "price1mOutputTokens"
> & {
	release: string;
	effort: string;
};

/** What the import reads from AA's site. */
export type AaSite = {
	models: AaModel[];
	/** Published task figures by AA slug. */
	costs: Map<string, TaskCost>;
};

function taskCost(record: AaRecord): TaskCost {
	const cost = record.intelligenceIndexCostPerTask?.cost.total;

	return {
		costPerTaskUsd: roundedOrNull(cost, 5),
		tokensPerTask: roundedOrNull(
			record.intelligenceIndexOutputTokensPerTask?.output,
			0,
		),
		secondsPerTask: roundedOrNull(record.intelligenceIndexTimePerTask, 1),
	};
}

function aaModel({ record, family, effort }: PlacedRecord): AaModel {
	return {
		slug: record.slug,
		name: record.name,
		release: family,
		effort,
		releaseDate: record.releaseDate,
		creator: { slug: record.creator.slug, name: record.creator.name },
		intelligenceIndex: record.intelligenceIndex,
		price1mInputTokens: roundedOrNull(record.price1mInputTokens, 6),
		price1mOutputTokens: roundedOrNull(record.price1mOutputTokens, 6),
	};
}

/** Every model the pages list, and its available task figures. */
export function aaSite(placed: readonly PlacedRecord[]): AaSite {
	const costs = new Map<string, TaskCost>();
	for (const { record } of placed) {
		costs.set(record.slug, taskCost(record));
	}
	return { models: placed.map(aaModel), costs };
}
