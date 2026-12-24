// Tells whether AA and slopalytics mean the same release at one catalog place.

import { Effect } from "effect";
import type { AaModel } from "./aa-site";
import type { SlopaPoint } from "./catalog";
import { CatalogMismatch } from "./catalog-checks";

/** AA's name without the effort it already states separately. A trailing
 * parenthetical with a digit is a date or version, so it stays. */
export function displayName(name: string): string {
	return name.replace(/\s*\([^)\d]*\)\s*$/, "");
}

/** Where a model sits in the catalog: its release (our family) and effort. */
export function placeKey(family: string, effort: string) {
	return `${family}@${effort}`;
}

/** Whether AA gave the point's key to another release. A corrected date or a
 * respelled name alone is still the same release; a reused key changes both. */
function isOtherRelease(point: SlopaPoint, aa: AaModel) {
	return (
		point.released !== aa.releaseDate &&
		displayName(point.name) !== displayName(aa.name)
	);
}

function reusedKey(point: SlopaPoint, aa: AaModel) {
	return (
		`${placeKey(point.family, point.effort)} is ` +
		`${displayName(aa.name)} (${aa.releaseDate}) on AA, ` +
		`${displayName(point.name)} (${point.released}) on slopalytics`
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
	if (atPlace && !isOtherRelease(point, atPlace)) return atPlace;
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
