import { cn } from "cn";

/** A choice that is solid while it is on. */
export function OptionButton({
	label,
	on,
	onClick,
	compact = false,
	className,
}: {
	label: string;
	on: boolean;
	onClick: () => void;
	/** Whether a mouse gets a smaller button; a finger never does. */
	compact?: boolean;
	className?: string;
}) {
	return (
		<button
			type="button"
			aria-pressed={on}
			onClick={onClick}
			className={cn(
				"cursor-pointer border-3 border-fg text-left leading-tight font-bold hover:underline aria-pressed:bg-fg aria-pressed:text-bg",
				compact
					? "min-h-8 px-2 text-16md max-sm:px-1.5 max-sm:text-15md pointer-coarse:min-h-11"
					: "min-h-11 px-3 py-1.5 text-17md",
				className,
			)}
		>
			{label}
		</button>
	);
}
