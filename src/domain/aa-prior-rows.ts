// Decides which rows of the shipped eval dataset a run may still use: a figure
// outlives a run only under the release it was read for.

import { rowKey, type ModelReading, type ResolvedRow } from "./aa-evals";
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
 * the model's effort. A model at an effort the catalog lacks speaks for its
 * family only when AA has none of the family at a listed effort. */
function reusedPoint(
	model: ModelReading,
	models: readonly ModelReading[],
	points: readonly CatalogPoint[],
) {
	const atEffort = points.filter((point) => point.effort === model.effort);
	const speaksElsewhere = models.some(
		(other) =>
			other.family === model.family &&
			points.some((point) => point.effort === other.effort),
	);
	if (!atEffort.length && speaksElsewhere) return undefined;
	const listed = atEffort.length ? atEffort : points;
	return listed.every((point) =>
		isOtherRelease(pointRelease(point), model.release),
	)
		? listed.at(0)
		: undefined;
}

/** The places AA filled with another release than the catalog lists, and their
 * families, each with what the two list. */
export function reusedKeys(models: readonly ModelReading[], catalog: Catalog) {
	const places = new Set<string>();
	const families = new Map<string, { place: string; listings: string }>();
	for (const model of models) {
		const point = reusedPoint(model, models, catalog.get(model.family) ?? []);
		if (!point) continue;
		places.add(placeKey(model.family, model.effort));
		if (families.has(model.family)) continue;
		const place = placeKey(point.family, point.effort);
		families.set(model.family, {
			place,
			listings: `${place} is ${describeRelease(model.release)} on AA, ${describeRelease(pointRelease(point))} in benchmarks.json`,
		});
	}
	return { places, families };
}

/** Whether the row belongs to the release the catalog lists at its place. */
function isListed(row: DatasetRow, catalog: Catalog) {
	return (catalog.get(row.family) ?? []).some(
		(point) =>
			point.effort === row.effort &&
			!isOtherRelease(pointRelease(point), row.release),
	);
}

/** The dataset's rows that stand in for a reused key: those of the listed
 * release, at the places this run has no fresh row for. */
export function keepListedRows(
	families: ReturnType<typeof reusedKeys>["families"],
	fresh: readonly ResolvedRow[],
	prior: readonly DatasetRow[],
	catalog: Catalog,
) {
	const filled = new Set(fresh.map((r) => placeKey(r.family, r.effort)));
	const kept = prior.filter(
		(row) =>
			families.has(row.family) &&
			!filled.has(placeKey(row.family, row.effort)) &&
			isListed(row, catalog),
	);
	const warnings = [...families].flatMap(([family, { place, listings }]) => {
		// AA's other effort filled a sole default: nothing there is left out.
		if (filled.has(place)) return [];
		const count = kept.filter((row) => row.family === family).length;
		return `${listings}; left AA's out and kept the ${count} eval row${count === 1 ? "" : "s"} of the listed release`;
	});
	return { kept, warnings };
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
