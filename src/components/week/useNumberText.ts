import { type ChangeEvent, useState } from "react";
import { type FieldEntry, parseEntry } from "#/lib/numberEntry";

/** A number field's text, whether it is one the field can't take, and what
 * typing in it does. */
export type NumberText = {
	text: string;
	invalid: boolean;
	onChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

function fieldText(value: number | null): string {
	return value === null ? "" : String(value);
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
	const [text, setText] = useState(() => fieldText(value));
	const [invalid, setInvalid] = useState(false);
	const [seen, setSeen] = useState(value);
	if (value !== seen) {
		setSeen(value);
		if (!says(parseEntry(text), value)) {
			setText(fieldText(value));
			setInvalid(false);
		}
	}
	function onChange({ target }: ChangeEvent<HTMLInputElement>) {
		const entry = parseEntry(target.value, target.validity.badInput);
		const next = reported(entry, clears);
		setText(target.value);
		setInvalid(next === undefined);
		if (next !== undefined) onNumber(next);
	}
	return { text, invalid, onChange };
}
