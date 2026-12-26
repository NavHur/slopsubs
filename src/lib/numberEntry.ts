import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

/** The numbers the page takes, typed or in a link. Any real week is well inside
 * them, and the strip's scale and every sum still work at both ends. */
export const ENTRY_RANGE = { minimum: 1e-6, maximum: 1e9 };

/** The number, or the end of the range it is past. */
export function inEntryRange(value: number): number {
	const { minimum, maximum } = ENTRY_RANGE;
	return Math.min(maximum, Math.max(minimum, value));
}

/** What a number field holds: nothing, text the page can't take, or a number. */
export type FieldEntry =
	| { kind: "blank" }
	| { kind: "invalid" }
	| { kind: "number"; value: number };

const decodeAmount = Schema.decodeUnknownOption(
	Schema.NumberFromString.check(Schema.isBetween(ENTRY_RANGE)),
);

/** `badInput` is the browser's word for number-field text with no number in it. */
export function parseEntry(text: string, badInput = false): FieldEntry {
	if (badInput) return { kind: "invalid" };
	if (text.trim() === "") return { kind: "blank" };
	const value = decodeAmount(text);
	return Option.isSome(value)
		? { kind: "number", value: value.value }
		: { kind: "invalid" };
}
