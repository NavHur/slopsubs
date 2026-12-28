import { ANSWER_ID } from "../page/anchors";

/** Finds the button like this one in the column beside it. */
function besideIt(button: HTMLButtonElement): HTMLElement | null | undefined {
	const column = button.closest("li");
	const next = column?.nextElementSibling ?? column?.previousElementSibling;
	return next?.querySelector<HTMLElement>("[data-remove]");
}

/** Takes a column out of the lineup. Its button goes too, so the focus moves to
 * the next column's, or to the answer after the last one. */
export function RemoveButton({
	name,
	onRemove,
}: {
	/** What the column is of. */
	name: string;
	onRemove: () => void;
}) {
	return (
		<button
			type="button"
			data-remove
			onClick={({ currentTarget }) => {
				const next =
					besideIt(currentTarget) ?? document.getElementById(ANSWER_ID);
				next?.focus({ preventScroll: true });
				onRemove();
			}}
			className="action min-h-8 pointer-coarse:min-h-11"
		>
			Remove<span className="sr-only"> {name}</span>
		</button>
	);
}
