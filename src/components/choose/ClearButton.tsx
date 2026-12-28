/** Empties a list, to start it anew. It stays once there is nothing left to
 * clear, so that the focus does too. */
export function ClearButton({
	list,
	isEmpty,
	onClear,
}: {
	/** What the list holds, for whoever hears the button on its own. */
	list: "plans" | "models";
	isEmpty: boolean;
	onClear: () => void;
}) {
	return (
		<button
			type="button"
			aria-label={`Clear the ${list}`}
			aria-disabled={isEmpty}
			onClick={() => {
				if (!isEmpty) onClear();
			}}
			className="action"
		>
			Clear
		</button>
	);
}
