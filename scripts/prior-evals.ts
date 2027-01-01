import { Effect } from "effect";
import { AA_EVAL_INDEX } from "../src/domain/aa-eval-index.ts";
import { LeaderboardDataError } from "../src/domain/leaderboards.ts";
import {
	type AaEvalRow,
	AaEvalsDatasetSchema,
	type CatalogPoint,
} from "../src/domain/model.ts";
import {
	describeRelease,
	isOfRelease,
	placeKey,
	pointRelease,
	type ReleaseChecked,
} from "../src/domain/release-identity.ts";
import { readJsonFile } from "./effects/files.ts";

/** The rows of the release the catalog lists at their place, and a warning for
 * each place whose rows are of another. Every row's place must be in the
 * catalog. */
export const dropStaleRows = Effect.fnUntraced(function* (
	rows: readonly AaEvalRow[],
	catalog: ReadonlyMap<string, readonly CatalogPoint[]>,
) {
	const current: ReleaseChecked<AaEvalRow>[] = [];
	const warnings = new Set<string>();
	for (const row of rows) {
		const place = placeKey(row.family, row.effort);
		const point = catalog
			.get(row.family)
			?.find(({ effort }) => effort === row.effort);
		if (!point)
			return yield* new LeaderboardDataError({
				message: `No catalog model for ${place}`,
			});
		const listed = pointRelease(point);
		if (isOfRelease(row, listed)) current.push(row);
		else
			warnings.add(
				`Left the ${place} eval rows out of the charts: they are of ${describeRelease(row.release)}, benchmarks.json lists ${describeRelease(listed)}`,
			);
	}
	return { rows: current, warnings: [...warnings] };
});

/** The dataset's rows a run may carry figures from: those of an unchanged
 * workload. */
export function readPriorEvals(path: string | URL) {
	return readJsonFile(AaEvalsDatasetSchema, path).pipe(
		Effect.map(({ rows, taskCounts }) => ({
			rows: rows.filter(
				(row) => taskCounts[row.eval] === AA_EVAL_INDEX[row.eval].tasks,
			),
		})),
	);
}
