import { ANSWER_ID } from "../page/anchors";

/** Focuses the button like this one in the next column, or the previous one, or
 * else the answer: the first that takes it, since a column may be hidden. */
function handOff(button: HTMLButtonElement) {
	const column = button.closest("li");
	const beside = [column?.nextElementSibling, column?.previousElementSibling];
	const targets = [
		...beside.map((each) => each?.querySelector<HTMLElement>("[data-remove]")),
		document.getElementById(ANSWER_ID),
	];
	for (const target of targets) {
		target?.focus({ preventScroll: true });
		if (target && document.activeElement === target) {
			// Once the column is gone, bring the focus into sight.
			requestAnimationFrame(() => target.scrollIntoView({ block: "nearest" }));
			return;
		}
	}
}

/** Takes a column out of the lineup. Its button goes too, so the focus moves. */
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
				handOff(currentTarget);
				onRemove();
			}}
			className="action min-h-8 pointer-coarse:min-h-11"
		>
			Remove<span className="sr-only"> {name}</span>
		</button>
	);
}
