// What the benchmark import takes from AA's model pages: each model's score,
// prices and release date, and the cost, tokens and time per task of those AA
// has run.

import type { AaRecord, PlacedRecord } from "./aa-model-pages";
import { roundedOrNull } from "./rounding";

/** What one Intelligence Index task costs a model, at AA's prices. */
export type TaskCost = {
	costPerTaskUsd: number;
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
	| "releaseDate"
	| "intelligenceIndex"
	| "price1mInputTokens"
	| "price1mOutputTokens"
> & {
	creator: AaRecord["creator"];
	release: string;
	effort: string;
};

/** What the import reads from AA's site. */
export type AaSite = {
	models: AaModel[];
	/** Task cost by AA slug, for the models AA has costed. */
	costs: Map<string, TaskCost>;
};

function taskCost(record: AaRecord): TaskCost | null {
	const cost = record.intelligenceIndexCostPerTask?.cost.total;
	if (cost === undefined) return null;
	return {
		costPerTaskUsd: Number(cost.toFixed(5)),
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

/** Every model the pages list, and each costed model's task cost. */
export function aaSite(placed: readonly PlacedRecord[]): AaSite {
	const costs = new Map<string, TaskCost>();
	for (const { record } of placed) {
		const cost = taskCost(record);
		if (cost) costs.set(record.slug, cost);
	}
	return { models: placed.map(aaModel), costs };
}
