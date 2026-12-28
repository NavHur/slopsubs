import { cn } from "cn";

/** A chart's choice, solid while it is on. A mouse gets a smaller one than a
 * finger does. */
export function OptionButton({
	label,
	on,
	onClick,
	className,
}: {
	label: string;
	on: boolean;
	onClick: () => void;
	className?: string;
}) {
	return (
		<button
			type="button"
			aria-pressed={on}
			onClick={onClick}
			className={cn(
				"min-h-8 cursor-pointer border-3 border-fg px-2 text-left text-16md leading-tight font-bold hover:underline aria-pressed:bg-fg aria-pressed:text-bg max-sm:px-1.5 max-sm:text-15md pointer-coarse:min-h-11",
				className,
			)}
		>
			{label}
		</button>
	);
}
