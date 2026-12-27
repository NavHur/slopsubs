import type { ReactNode } from "react";

/**
 * A native select drawn as a word in a sentence. The select lies invisibly
 * over its text, so the word is only as wide as the choice it shows, and
 * pressing it opens the system's own list. A mark after the word belongs in
 * `end`, where it can't start a line on its own.
 */
export function InlineSelect({
	label,
	text,
	end = "",
	value,
	onChange,
	children,
}: {
	label: string;
	/** The current choice as the sentence puts it. */
	text: string;
	/** The sentence's mark after it. */
	end?: string;
	value: string;
	onChange: (value: string) => void;
	/** The options. */
	children: ReactNode;
}) {
	return (
		<span className="group/word relative inline-block max-w-full has-focus-visible:outline-4 has-focus-visible:outline-offset-3 has-focus-visible:outline-fg">
			<span
				aria-hidden="true"
				className="handle group-hover/word:decoration-[0.2em]"
			>
				{text}
			</span>
			{end}
			<select
				aria-label={label}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				className="absolute inset-0 size-full cursor-pointer appearance-none text-18md opacity-0"
			>
				{children}
			</select>
		</span>
	);
}
