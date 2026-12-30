import type { ReactNode } from "react";

/** A button that opens a list of choices. */
export function ListOpener({
	onOpen,
	className,
	children,
}: {
	onOpen: () => void;
	className: string;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			aria-haspopup="dialog"
			onClick={({ currentTarget }) => {
				// Closing returns focus here, and Safari doesn't focus a pressed button.
				currentTarget.focus();
				onOpen();
			}}
			className={className}
		>
			{children}
		</button>
	);
}
