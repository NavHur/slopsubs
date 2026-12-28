import type { ReactNode } from "react";

/**
 * A native select drawn as a box round a word in a sentence. The select lies
 * invisibly over its text, so the box is only as wide as the choice it shows,
 * and pressing it opens the system's own list.
 */
export function InlineSelect({
	label,
	text,
	value,
	onChange,
	children,
}: {
	label: string;
	/** The current choice as the sentence puts it. */
	text: string;
	value: string;
	onChange: (value: string) => void;
	/** The options. */
	children: ReactNode;
}) {
	return (
		<span className="boxed-word">
			<span aria-hidden="true">{text}</span>
			<select
				aria-label={label}
				value={value}
				onChange={(event) => onChange(event.target.value)}
			>
				{children}
			</select>
		</span>
	);
}
