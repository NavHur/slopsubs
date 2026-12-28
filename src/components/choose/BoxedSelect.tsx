import type { ReactNode } from "react";

/** A native select in a box, which looks like the buttons beside it. */
export function BoxedSelect({
	label,
	value,
	onChange,
	children,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
	/** The options. */
	children: ReactNode;
}) {
	return (
		<span className="boxed-select">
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
