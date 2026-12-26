// Decides which rows of the shipped eval dataset a run may still use: a figure
// outlives a run only under the release it was read for.

import {
	rowKey,
	type EvalRow,
	type ModelReading,
	type ResolvedRow,
} from "./aa-evals";
import type { CatalogPoint } from "./model";
import {
	describeRelease,
	isOtherRelease,
	placeKey,
	pointRelease,
} from "./release-identity";

/** A row as the dataset ships it: the time its tokens take, not the speed. */
export type DatasetRow = Omit<ResolvedRow, "outputSpeed"> & {
	secondsPerTask: number | null;
};

type Catalog = ReadonlyMap<string, readonly CatalogPoint[]>;

/** The catalog point whose key AA gave to another release, if any: the one at
 * the model's effort, or any of the family's when the catalog has none there. */
function reusedPoint(
	{ effort, release }: ModelReading,
	points: readonly CatalogPoint[],
) {
	const atEffort = points.filter((point) => point.effort === effort);
	const listed = atEffort.length ? atEffort : points;
	return listed.every((point) => isOtherRelease(pointRelease(point), release))
		? listed.at(0)
		: undefined;
}

/** The catalog families whose key AA gave to another release, each with what
 * the two list. */
function reusedFamilies(models: readonly ModelReading[], catalog: Catalog) {
	const reused = new Map<string, string>();
	for (const model of models) {
		const point = reusedPoint(model, catalog.get(model.family) ?? []);
		if (!point || reused.has(model.family)) continue;
		reused.set(
			model.family,
			`${placeKey(model.family, model.effort)} is ${describeRelease(model.release)} on AA, ${describeRelease(pointRelease(point))} in benchmarks.json`,
		);
	}
	return reused;
}

/** Whether the row belongs to the release the catalog lists at its place. */
function isListed(row: DatasetRow, catalog: Catalog) {
	return (catalog.get(row.family) ?? []).some(
		(point) =>
			point.effort === row.effort &&
			!isOtherRelease(pointRelease(point), row.release),
	);
}

/** Sets aside the families whose key AA gave to another release. AA's rows for
 * them would file the new release under the old one's name, so the dataset's
 * rows stand until the catalog catches up. */
export function keepReusedFamilies(
	raw: readonly EvalRow[],
	models: readonly ModelReading[],
	prior: readonly DatasetRow[],
	catalog: Catalog,
) {
	const reused = reusedFamilies(models, catalog);
	const kept = prior.filter(
		(row) => reused.has(row.family) && isListed(row, catalog),
	);
	const warnings = [...reused].map(([family, listings]) => {
		const count = kept.filter((row) => row.family === family).length;
		return `${listings}; left AA's out and kept the ${count} eval rows of the listed release`;
	});
	return { raw: raw.filter((row) => !reused.has(row.family)), kept, warnings };
}

/** Finds each fresh row's prior row, skipping one read for another release. */
export function priorOfSameRelease(priorRows: readonly DatasetRow[]) {
	const prior = new Map(priorRows.map((row) => [rowKey(row), row]));
	const warnings = new Set<string>();
	function priorOf(row: ResolvedRow) {
		const before = prior.get(rowKey(row));
		if (!before || !isOtherRelease(before.release, row.release)) return before;
		warnings.add(
			`${placeKey(row.family, row.effort)} was ${describeRelease(before.release)} and is now ${describeRelease(row.release)} on AA; carried none of its earlier task figures`,
		);
		return undefined;
	}
	return { priorOf, warnings };
}
