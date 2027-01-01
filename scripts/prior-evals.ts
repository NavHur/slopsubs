import { Console, Effect } from "effect";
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
	listedRelease,
	placeKey,
	type ReleaseChecked,
} from "../src/domain/release-identity.ts";
import { readJsonFile } from "./effects/files.ts";

/** The rows of the release the catalog lists at their place, a warning for each
 * place whose rows are of another, and the places the catalog lacks. */
function splitByRelease(
	rows: readonly AaEvalRow[],
	catalog: ReadonlyMap<string, readonly CatalogPoint[]>,
) {
	const current: ReleaseChecked<AaEvalRow>[] = [];
	const warnings = new Set<string>();
	const unlisted = new Set<string>();
	for (const row of rows) {
		const place = placeKey(row.family, row.effort);
		const listed = listedRelease(catalog, row);
		if (!listed) unlisted.add(place);
		else if (isOfRelease(row, listed)) current.push(row);
		else
			warnings.add(
				`Left the ${place} eval rows out of the charts: they are of ${describeRelease(row.release)}, benchmarks.json lists ${describeRelease(listed)}`,
			);
	}
	return { current, warnings, unlisted };
}

/** The rows of the release the catalog lists at their place, after warning of
 * those of another. Fails, after those warnings, on a row at a place the
 * catalog lacks. */
export const dropStaleRows = Effect.fnUntraced(function* (
	rows: readonly AaEvalRow[],
	catalog: ReadonlyMap<string, readonly CatalogPoint[]>,
) {
	const { current, warnings, unlisted } = splitByRelease(rows, catalog);
	for (const warning of warnings) yield* Console.warn(warning);
	const [missing] = unlisted;
	if (missing)
		return yield* new LeaderboardDataError({
			message: `No catalog model for ${missing}`,
		});
	return current;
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
