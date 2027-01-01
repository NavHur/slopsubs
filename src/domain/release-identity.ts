// Tells whether two listings of one catalog place mean the same release.

import { Brand, Effect } from "effect";
import type { AaModel } from "./aa-site";
import type { SlopaPoint } from "./catalog";
import { CatalogMismatch } from "./catalog-checks";
import type { CatalogPoint, Release } from "./model";

/** AA's name without the effort it already states separately. A trailing
 * parenthetical with a digit is a date or version, so it stays. */
export function displayName(name: string): string {
	return name.replace(/\s*\([^)\d]*\)\s*$/, "");
}

export type PlaceKey = string & Brand.Brand<"PlaceKey">;
const toPlaceKey = Brand.nominal<PlaceKey>();

/** Where a model sits in the catalog: its family (AA's `release.slug`) and
 * effort. */
export function placeKey(family: string, effort: string): PlaceKey {
	return toPlaceKey(`${family}@${effort}`);
}

/** The release an AA record describes. */
export function aaRelease(aa: Pick<AaModel, "name" | "releaseDate">): Release {
	return { name: displayName(aa.name), released: aa.releaseDate };
}

/** The release a slopalytics or catalog point describes. */
export function pointRelease({ name, released }: Release): Release {
	return { name: displayName(name), released };
}

/** The release the catalog lists at the row's place, if it lists the place. */
export function listedRelease(
	catalog: ReadonlyMap<string, readonly CatalogPoint[]>,
	row: { family: string; effort: string },
) {
	const point = catalog
		.get(row.family)
		?.find(({ effort }) => effort === row.effort);
	return point && pointRelease(point);
}

/** Whether one key's two listings are different releases. A corrected date or
 * a respelled name alone is still the same release; a reused key changes both. */
export function isOtherRelease(a: Release, b: Release) {
	return a.released !== b.released && a.name !== b.name;
}

declare const releaseChecked: unique symbol;

/** A row whose figures belong to the release it is used under. Only
 * `isOfRelease` makes one. */
export type ReleaseChecked<Row> = Row & { readonly [releaseChecked]: true };

/** Whether the row belongs to the release. */
export function isOfRelease<Row extends { release: Release }>(
	row: Row,
	release: Release,
): row is ReleaseChecked<Row> {
	return !isOtherRelease(row.release, release);
}

export function describeRelease({ name, released }: Release) {
	return `${name} (${released})`;
}

/** The sentence for a place AA and another source list different releases at. */
export function describeReuse(
	place: PlaceKey,
	onAa: Release,
	other: Release,
	source: string,
) {
	return `${place} is ${describeRelease(onAa)} on AA, ${describeRelease(other)} ${source}`;
}

function reusedKey(point: SlopaPoint, aa: AaModel) {
	return describeReuse(
		placeKey(point.family, point.effort),
		aaRelease(aa),
		pointRelease(point),
		"on slopalytics",
	);
}

/** AA's model for the point's release, out of the one at its place; null for
 * an uncovered point AA lists nothing for, or another release. A covered point
 * without its release on AA stops the merge. */
export const aaForPoint = Effect.fnUntraced(function* (
	point: SlopaPoint,
	atPlace: AaModel | undefined,
	covered: boolean,
	warnings: string[],
) {
	if (atPlace && !isOtherRelease(pointRelease(point), aaRelease(atPlace)))
		return atPlace;
	const { id, name, family, effort } = point;
	if (covered)
		return yield* new CatalogMismatch({
			message: atPlace
				? reusedKey(point, atPlace)
				: `AA has no model for ${id} (${name}): nothing at ${placeKey(family, effort)}`,
		});
	if (atPlace) warnings.push(`${reusedKey(point, atPlace)}; left out`);
	return null;
});
