// Decides which rows of the shipped eval dataset a run may still use: a figure
// outlives a run only under the release it was read for.

import { rowKey, type ModelReading, type ResolvedRow } from "./aa-evals";
import type { CatalogPoint } from "./model";
import {
	describeRelease,
	describeReuse,
	isOtherRelease,
	isOfRelease,
	type PlaceKey,
	placeKey,
	pointRelease,
	type ReleaseChecked,
} from "./release-identity";

/** A row as the dataset ships it: the time its tokens take, not the speed. */
export type DatasetRow = Omit<ResolvedRow, "outputSpeed"> & {
	secondsPerTask: number | null;
};

type Catalog = ReadonlyMap<string, readonly CatalogPoint[]>;

/** The catalog point whose key AA gave to another release, if any: the one at
 * the model's effort, or for an unlisted effort any, when all are another. */
function reusedPoint(model: ModelReading, points: readonly CatalogPoint[]) {
	const atEffort = points.filter((point) => point.effort === model.effort);
	const listed = atEffort.length ? atEffort : points;
	return listed.every((point) =>
		isOtherRelease(pointRelease(point), model.release),
	)
		? listed.at(0)
		: undefined;
}

/** A model at an effort the catalog lacks, beside one of its family at a listed
 * effort, which then says whether the family's key was reused. */
function isSpokenFor(
	model: ModelReading,
	models: readonly ModelReading[],
	points: readonly CatalogPoint[],
) {
	function isListedEffort({ effort }: ModelReading) {
		return points.some((point) => point.effort === effort);
	}
	return (
		!isListedEffort(model) &&
		models.some(
			(other) => other.family === model.family && isListedEffort(other),
		)
	);
}

/** What AA and the catalog list, naming the catalog's place when it differs. */
function listing(model: ModelReading, point: CatalogPoint) {
	const onAa = placeKey(model.family, model.effort);
	const listedAt = placeKey(point.family, point.effort);
	return describeReuse(
		onAa,
		model.release,
		pointRelease(point),
		onAa === listedAt
			? "in benchmarks.json"
			: `at ${listedAt} in benchmarks.json`,
	);
}

/** A moved effort's catalog place, and the warning's listing for it. */
function movedEffort(model: ModelReading, point: CatalogPoint) {
	const place = placeKey(point.family, point.effort);
	return { place, listing: listing(model, point) };
}

/** The places where AA lists another release than the catalog, and the reused
 * families, each with what the two list at every moved effort that no sibling
 * at a listed effort speaks for. */
export function reusedKeys(models: readonly ModelReading[], catalog: Catalog) {
	const places = new Set<PlaceKey>();
	const families = new Map<string, { place: PlaceKey; listing: string }[]>();
	for (const model of models) {
		const points = catalog.get(model.family) ?? [];
		const point = reusedPoint(model, points);
		if (!point) continue;
		places.add(placeKey(model.family, model.effort));
		if (isSpokenFor(model, models, points)) continue;
		families.set(model.family, [
			...(families.get(model.family) ?? []),
			movedEffort(model, point),
		]);
	}
	return { places, families };
}

/** The row, if it belongs to the release the catalog lists at its place. */
function ofListedRelease(row: DatasetRow, catalog: Catalog) {
	const point = catalog
		.get(row.family)
		?.find(({ effort }) => effort === row.effort);
	return point && isOfRelease(row, pointRelease(point)) ? [row] : [];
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
	const kept: ReleaseChecked<DatasetRow>[] = prior
		.filter(
			(row) =>
				families.has(row.family) &&
				!filled.has(placeKey(row.family, row.effort)),
		)
		.flatMap((row) => ofListedRelease(row, catalog));
	const warnings = [...families].flatMap(([family, moved]) => {
		// AA's other effort filled a sole default: nothing there is left out.
		const unfilled = moved.filter(({ place }) => !filled.has(place));
		if (!unfilled.length) return [];
		const listings = unfilled.map((m) => m.listing).join("; ");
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
		if (!before || isOfRelease(before, row.release)) return before;
		warnings.add(
			`${placeKey(row.family, row.effort)} was ${describeRelease(before.release)} and is now ${describeRelease(row.release)} on AA; carried none of its earlier task figures`,
		);
		return undefined;
	}
	return { priorOf, warnings };
}
