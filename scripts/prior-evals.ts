import { Effect, Predicate, Schema } from "effect";
import { AA_EVAL_INDEX } from "../src/domain/aa-eval-index.ts";
import { RETIRED_AA_EVAL } from "../src/domain/enums.ts";
import {
	type AaEvalRow,
	type AaEvalsDataset,
	AaEvalsDatasetSchema,
	type CatalogPoint,
} from "../src/domain/model.ts";
import {
	describeRelease,
	isOtherRelease,
	placeKey,
	pointRelease,
} from "../src/domain/release-identity.ts";
import { decodeFileValue, readJsonFile } from "./effects/files.ts";
import { UNRECORDED_RELEASES } from "./unrecorded-releases.ts";

export function keepBaseEntry(item: Schema.Json) {
	if (!Predicate.isObjectOrArray(item)) return item !== RETIRED_AA_EVAL.id;
	return !("eval" in item) || item.eval !== RETIRED_AA_EVAL.id;
}

// GDP.pdf changed workload at the same count, so omit it from v5.0.
const legacyCounts: NonNullable<AaEvalsDataset["taskCounts"]> = {
	"aa-briefcase": 91,
	"automationbench-aa": 657,
	"terminalbench-4-1": 66,
	"frontiercode-2-0": 132,
	omniscience: 3000,
	"hle-diamond": 1000,
	"terminal-bench-science": 70,
};

/** The row with its release, or nothing when no one knows which it was. */
function withRelease(row: AaEvalRow) {
	const release = row.release ?? UNRECORDED_RELEASES.get(row.family);
	return release ? [{ ...row, release }] : [];
}

/** Why the row is not of the release the catalog lists at its place, if it isn't.
 * A row at an unlisted place has nothing to differ from. */
function staleness(
	row: AaEvalRow,
	catalog: ReadonlyMap<string, readonly CatalogPoint[]>,
) {
	const point = catalog
		.get(row.family)
		?.find(({ effort }) => effort === row.effort);
	if (!point) return undefined;
	const release = withRelease(row).at(0)?.release;
	const listed = pointRelease(point);
	if (release && !isOtherRelease(listed, release)) return undefined;
	const was = release ? describeRelease(release) : "an unknown release";
	return `Left the ${placeKey(row.family, row.effort)} eval rows out of the charts: they are of ${was}, benchmarks.json lists ${describeRelease(listed)}`;
}

/** Leaves out the rows of a release the catalog no longer lists. */
export function dropStaleRows(
	rows: readonly AaEvalRow[],
	catalog: Parameters<typeof staleness>[1],
) {
	const warnings = new Set<string>();
	const current = rows.filter((row) => {
		const warning = staleness(row, catalog);
		if (warning) warnings.add(warning);
		return !warning;
	});
	return { rows: current, warnings: [...warnings] };
}

/** The dataset's rows a run may carry figures from: those of an unchanged
 * workload whose release is known. */
export function readPriorEvals(path: string | URL) {
	return readJsonFile(
		Schema.Struct({
			...AaEvalsDatasetSchema.fields,
			evals: Schema.Array(Schema.Json),
			rows: Schema.Array(Schema.Json),
		}),
		path,
	).pipe(
		Effect.flatMap((data) =>
			decodeFileValue(AaEvalsDatasetSchema, path, {
				...data,
				evals: data.evals.filter(keepBaseEntry),
				rows: data.rows.filter(keepBaseEntry),
			}),
		),
		Effect.map(({ rows, taskCounts = legacyCounts }) => ({
			rows: rows
				.filter((row) => taskCounts[row.eval] === AA_EVAL_INDEX[row.eval].tasks)
				.flatMap(withRelease),
		})),
	);
}
