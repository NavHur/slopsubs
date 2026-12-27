import { type InputEvent, useState } from "react";
import { type FieldEntry, parseEntry } from "#/lib/numberEntry";

/** A number field's text, whether it is one the field can't take, and what
 * typing in it does. */
export type NumberText = {
	text: string;
	invalid: boolean;
	/** For each edit. React's `onChange` skips one that leaves the value empty,
	 * as when text with no number in it is cleared. */
	onInput: (event: InputEvent<HTMLInputElement>) => void;
	/** Drops what was typed for the value's own text. */
	reset: () => void;
};

/** The field as `value` alone fills it. */
function typedAs(value: number | null) {
	return { text: value === null ? "" : String(value), invalid: false };
}

function says(entry: FieldEntry, value: number | null): boolean {
	return entry.kind === "number" ? entry.value === value : value === null;
}

/** The number an entry reports: null for a field cleared on purpose, and
 * undefined for one that isn't a number the field takes. */
function reported(entry: FieldEntry, clears: boolean) {
	if (entry.kind === "number") return entry.value;
	return clears && entry.kind === "blank" ? null : undefined;
}

/**
 * A number field's text, kept as typed ("1.", "") while it stands for `value`
 * and replaced when `value` changes from outside, as when the strip is dragged.
 * Each valid number is reported at once. An empty field reports null if it
 * `clears`; otherwise it is invalid, like text that isn't a number above 0.
 */
export function useNumberText({
	value,
	onNumber,
	clears = false,
}: {
	value: number | null;
	onNumber: (value: number | null) => void;
	clears?: boolean;
}): NumberText {
	const [{ text, invalid }, setTyped] = useState(() => typedAs(value));
	const [seen, setSeen] = useState(value);
	if (value !== seen) {
		setSeen(value);
		if (!says(parseEntry(text), value)) setTyped(typedAs(value));
	}
	function onInput({ currentTarget }: InputEvent<HTMLInputElement>) {
		const { value: typed, validity } = currentTarget;
		const next = reported(parseEntry(typed, validity.badInput), clears);
		setTyped({ text: typed, invalid: next === undefined });
		if (next !== undefined) onNumber(next);
	}
	function reset() {
		setTyped(typedAs(value));
	}
	return { text, invalid, onInput, reset };
}
