// Turns AA's placed model records into eval rows: each eval's score and cost
// per task, filed under the catalog's families and efforts.

import { Effect } from "effect";
import { AA_EVAL_INDEX, isAaEvalId } from "./aa-eval-index";
import { AaImportError } from "./aa-import-error";
import type { AaRecord, CatalogPlace, PlacedRecord } from "./aa-model-pages";
import { AA_EVAL_IDS } from "./enums";
import type { AaEvalId } from "./eval-units";
import type { BenchmarkPoint, Effort, Release } from "./model";
import { aaRelease } from "./release-identity";
import { roundedOrNull } from "./rounding";

const COST_DECIMALS = 5;

/** A website row, under the catalog place its record fills; see
 * `readAaModelPages`. The model pages carry the cost per task but no tokens, so
 * those start null. */
export type EvalRow = {
	family: string;
	effort: string;
	eval: AaEvalId;
	release: Release;
	score: number;
	costPerTaskUsd: number | null;
	tokensPerTask: number | null;
	/** The model's output tokens per second, which turns tokens into time. */
	outputSpeed: number | null;
};

/** A website row filed under a model the catalog lists. */
export type ResolvedRow = EvalRow & { effort: Effort };

/** How far apart the record's weighted costs and its total may be, relative to
 * the total, before the index is taken to have changed. */
const COST_SUM_TOLERANCE = 1e-4;

/** The eval AA's cost entry is for. Fails on one the importer lacks a weight for. */
const costedEval = Effect.fnUntraced(function* (slug: string) {
	if (!isAaEvalId(slug))
		return yield* new AaImportError({
			message: `AA's index costs an unknown eval: ${slug}`,
		});
	return slug;
});

/** Stores the unweighted cost per task and returns its weighted contribution to the index. */
const addCost = Effect.fnUntraced(function* (
	costs: Map<AaEvalId, number>,
	model: string,
	{ slug, weightedCostPerTask }: { slug: string; weightedCostPerTask: number },
) {
	const evalId = yield* costedEval(slug);
	if (costs.has(evalId))
		return yield* new AaImportError({
			message: `AA's index costs ${slug} twice for ${model}`,
		});
	costs.set(evalId, weightedCostPerTask / AA_EVAL_INDEX[evalId].weight);
	return weightedCostPerTask;
});

/** The record's cost per task for each eval it costs: AA's weighted cost over
 * the eval's weight in the index. Fails when the costs do not add up to the
 * record's index total, cover an eval the importer lacks a weight for, or cover
 * one eval twice. */
const recordCosts = Effect.fnUntraced(function* (record: AaRecord) {
	const costs = new Map<AaEvalId, number>();
	const index = record.intelligenceIndexCostPerTask;
	if (!index) return costs;
	let weighted = 0;
	for (const entry of index.evaluations)
		weighted += yield* addCost(costs, record.slug, entry);
	yield* checkCostSum(record.slug, weighted, index.cost.total);
	return costs;
});

const checkCostSum = Effect.fnUntraced(function* (
	slug: string,
	weighted: number,
	total: number,
) {
	if (Math.abs(weighted - total) > total * COST_SUM_TOLERANCE)
		yield* new AaImportError({
			message: `The weighted costs for ${slug} add up to ${weighted}, but AA's index cost is ${total}`,
		});
});

/** One row per eval the record has a score for. */
const recordRows = Effect.fnUntraced(function* (
	{ record, family, effort }: PlacedRecord,
	release: Release,
) {
	const costs = yield* recordCosts(record);
	const speed = yield* outputSpeed(record);
	return AA_EVAL_IDS.flatMap((id): EvalRow[] => {
		const score = AA_EVAL_INDEX[id].score(record);
		if (score === null || score === undefined) return [];
		return [
			{
				family,
				effort,
				eval: id,
				release,
				score,
				costPerTaskUsd: roundedOrNull(costs.get(id), COST_DECIMALS),
				tokensPerTask: null,
				outputSpeed: speed,
			},
		];
	});
});

/** A model page's record, read. */
export type ModelReading = CatalogPlace & {
	id: string;
	release: Release;
	slug: string;
	rows: EvalRow[];
	/** The index's output tokens per task, the sum of the evals' weighted tokens. */
	indexOutputTokens: number | null;
};

const outputSpeed = Effect.fnUntraced(function* (record: AaRecord) {
	const tokens = record.intelligenceIndexOutputTokensPerTask?.output;
	const seconds = record.intelligenceIndexTimePerTask;
	if (!tokens || !seconds) return null;
	const speed = tokens / seconds;
	if (!Number.isFinite(speed) || speed <= 0)
		return yield* new AaImportError({
			message: `AA's index output speed for ${record.slug} is not usable`,
		});
	return speed;
});

/** Each placed record's eval rows and index output tokens. */
export function readModels(placed: readonly PlacedRecord[]) {
	return Effect.forEach(
		placed,
		Effect.fnUntraced(function* (model) {
			const { record, family, effort } = model;
			const release = aaRelease(record);
			return {
				family,
				effort,
				release,
				id: record.id,
				slug: record.slug,
				rows: yield* recordRows(model, release),
				indexOutputTokens:
					record.intelligenceIndexOutputTokensPerTask?.output ?? null,
			} satisfies ModelReading;
		}),
	);
}

/** Website rows the import skipped, and efforts it filed under a sole default. */
export type Skips = {
	families: Set<string>;
	efforts: Set<string>;
	mappedToDefault: Set<string>;
};

type Resolution = {
	byFamily: Map<string, BenchmarkPoint[]>;
	/** Each catalog family's distinct website efforts. */
	siteEfforts: Map<string, Set<string>>;
	skips: Skips;
};

/** The family's one default model, when the website lists it at one effort. */
function soleDefault(
	candidates: BenchmarkPoint[],
	siteEffortCount: number,
): BenchmarkPoint | null {
	const [only, ...rest] = candidates;
	return siteEffortCount === 1 && !rest.length && only.effort === "default"
		? only
		: null;
}

/** The row filed under the catalog's family and effort, or null if skipped. */
function resolveRow(r: EvalRow, resolution: Resolution): ResolvedRow | null {
	const candidates = resolution.byFamily.get(r.family);
	if (!candidates) {
		resolution.skips.families.add(r.family);
		return null;
	}
	return atEffort(r, candidates, resolution);
}

function atEffort(
	r: EvalRow,
	candidates: BenchmarkPoint[],
	resolution: Resolution,
): ResolvedRow | null {
	const { skips } = resolution;
	const { family } = r;
	const exact = candidates.find((m) => m.effort === r.effort) ?? null;
	const siteEffortCount = resolution.siteEfforts.get(family)?.size ?? 0;
	const match = exact ?? soleDefault(candidates, siteEffortCount);
	if (!match) {
		// The website carries efforts the catalog can't price; they skip the chart.
		skips.efforts.add(`${r.family} (${r.effort})`);
		return null;
	}
	if (!exact) skips.mappedToDefault.add(`${r.family} (${r.effort})`);
	return { ...r, family, effort: match.effort };
}

function siteEffortsOf(raw: EvalRow[]): Map<string, Set<string>> {
	const efforts = new Map<string, Set<string>>();
	for (const r of raw) {
		efforts.set(r.family, (efforts.get(r.family) ?? new Set()).add(r.effort));
	}
	return efforts;
}

/** The key a resolved row is unique by across the dataset. */
export function rowKey(r: { family: string; effort: string; eval: string }) {
	return `${r.family}@${r.effort}@${r.eval}`;
}

/** Resolves rows against the catalog, failing loud on duplicates. */
export const resolveRows = Effect.fnUntraced(function* (
	raw: EvalRow[],
	byFamily: Map<string, BenchmarkPoint[]>,
) {
	const skips: Skips = {
		families: new Set(),
		efforts: new Set(),
		mappedToDefault: new Set(),
	};
	const resolution = { byFamily, siteEfforts: siteEffortsOf(raw), skips };
	const rows = new Map<string, ResolvedRow>();
	for (const r of raw) {
		const row = resolveRow(r, resolution);
		if (!row) continue;
		const key = rowKey(row);
		if (rows.has(key))
			return yield* new AaImportError({ message: `Two rows for ${key}` });
		rows.set(key, row);
	}
	return { rows: [...rows.values()], skips };
});
