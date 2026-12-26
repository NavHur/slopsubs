import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

/** What a number field holds: nothing, text that isn't a positive number, or one. */
export type FieldEntry =
	| { kind: "blank" }
	| { kind: "invalid" }
	| { kind: "number"; value: number };

const decodeAmount = Schema.decodeUnknownOption(
	Schema.NumberFromString.check(Schema.isFinite(), Schema.isGreaterThan(0)),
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
