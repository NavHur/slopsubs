export function ResetButton({
	disabled,
	onReset,
}: {
	disabled: boolean;
	onReset: () => void;
}) {
	return (
		<button
			type="button"
			aria-label="Reset models"
			title="Reset to the default models"
			disabled={disabled}
			onClick={onReset}
			className="-mr-1 p-1 text-subtle hover:text-fg disabled:opacity-40 disabled:hover:text-subtle max-lg:-mr-2 max-lg:p-3"
		>
			<ResetIcon />
		</button>
	);
}

function ResetIcon() {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 16 16"
			className="size-3.5"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.5"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9" />
			<path d="M2.5 2.5v2.5H5" />
		</svg>
	);
}
