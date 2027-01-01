import { Data, Effect } from "effect";
import { type AaEvalId, chartScore } from "./eval-units.ts";
import type { AaEvalRow, BenchmarkPoint, FrontierCodeRow } from "./model";
import {
	type PlaceKey,
	placeKey,
	type ReleaseChecked,
} from "./release-identity.ts";

export class LeaderboardDataError extends Data.TaggedError(
	"LeaderboardDataError",
)<{ message: string }> {}

/**
 * FrontierCode rows as chart points, named, labelled and priced from the
 * Artificial Analysis catalog. Every row's family must be in the catalog.
 */
export const frontierCodePoints = Effect.fnUntraced(function* (
	rows: readonly FrontierCodeRow[],
	catalog: readonly BenchmarkPoint[],
) {
	const modelOf = new Map(catalog.map((m) => [m.family, m] as const));
	const effortOf = new Map(catalog.map((m) => [m.effort, m] as const));
	return yield* Effect.forEach(
		rows,
		Effect.fnUntraced(function* (row) {
			const model = modelOf.get(row.family);
			const effort = effortOf.get(row.effort);
			if (!model)
				return yield* new LeaderboardDataError({
					message: `No catalog model for ${row.family}`,
				});
			if (!effort)
				return yield* new LeaderboardDataError({
					message: `No catalog label for effort ${row.effort}`,
				});
			return {
				...model,
				id: placeKey(row.family, row.effort),
				effort: row.effort,
				effortLabel: effort.effortLabel,
				effortOrder: effort.effortOrder,
				score: row.score,
				costPerTaskUsd: row.costPerTaskUsd,
				tokensPerTask: row.tokensPerTask,
				// The catalog's time is its own benchmark's; FrontierCode reports none.
				secondsPerTask: null,
			};
		}),
	);
});

/**
 * AA Intelligence Index eval rows as chart points, named, labelled and priced
 * from the Artificial Analysis catalog, scored in the eval's chart unit. Every
 * row's (family, effort) must be in the catalog.
 */
export const evalPoints = Effect.fnUntraced(function* (
	rows: readonly ReleaseChecked<AaEvalRow>[],
	catalog: readonly BenchmarkPoint[],
	evalId: AaEvalId,
) {
	const modelOf = new Map<PlaceKey, BenchmarkPoint>(
		catalog.map((m) => [placeKey(m.family, m.effort), m]),
	);
	return yield* Effect.forEach(
		rows.filter((row) => row.eval === evalId),
		Effect.fnUntraced(function* (row) {
			const id = placeKey(row.family, row.effort);
			const model = modelOf.get(id);
			if (!model)
				return yield* new LeaderboardDataError({
					message: `No catalog model for ${id}`,
				});
			return {
				...model,
				id,
				score: chartScore(evalId, row.score),
				costPerTaskUsd: row.costPerTaskUsd,
				tokensPerTask: row.tokensPerTask,
				secondsPerTask: row.secondsPerTask,
			};
		}),
	);
});
