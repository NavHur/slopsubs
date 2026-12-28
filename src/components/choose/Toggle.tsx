import type { ReactNode } from "react";

/** A plan or a model to compare, filled while it is picked. */
export function Toggle({
	on,
	thin = false,
	onPress,
	children,
}: {
	on: boolean;
	/** Drawn with a thin edge while it is off: it can't do much for the week. */
	thin?: boolean;
	onPress: (button: HTMLButtonElement) => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			aria-pressed={on}
			data-thin={thin || undefined}
			onClick={(event) => onPress(event.currentTarget)}
			className="toggle"
		>
			{children}
		</button>
	);
}
