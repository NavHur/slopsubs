import type { ReactNode } from "react";

/** A plan or a model to compare, filled while it is picked. */
export function Toggle({
	on,
	faint = false,
	hint,
	isIdle = false,
	onPress,
	children,
}: {
	on: boolean;
	/** Drawn faint while it is off: it can't do much for the week. */
	faint?: boolean;
	/** What a mouse reads over it. */
	hint?: string;
	/** Pressing it does nothing, though it stays in reach. */
	isIdle?: boolean;
	onPress: (button: HTMLButtonElement) => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			aria-pressed={on}
			aria-disabled={isIdle || undefined}
			data-faint={faint || undefined}
			title={hint}
			onClick={(event) => onPress(event.currentTarget)}
			className="toggle"
		>
			{children}
		</button>
	);
}
