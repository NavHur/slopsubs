export function RovingHint({
	id,
	items,
}: {
	id: string;
	items: "points" | "models";
}) {
	return (
		<p id={id} hidden>
			Arrow keys move between {items}.
		</p>
	);
}
