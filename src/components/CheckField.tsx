import type { ReactNode } from "react";

/** A checkbox and its label. */
export function CheckField({
	checked,
	onChange,
	children,
}: {
	checked: boolean;
	onChange: (checked: boolean) => void;
	children: ReactNode;
}) {
	return (
		<label className="flex min-h-11 cursor-pointer items-center gap-2 text-17md font-bold sm:gap-2.5 sm:text-18md">
			<input
				type="checkbox"
				checked={checked}
				onChange={(event) => onChange(event.target.checked)}
				className="check"
			/>
			{children}
		</label>
	);
}
