/** The name of a list of choices, unless the dialog around it names it. */
export function BoardTitle({
	id,
	children,
}: {
	/** Without one, there is no title. */
	id: string | undefined;
	children: string;
}) {
	if (id === undefined) return null;
	return (
		<h2 id={id} tabIndex={-1} className="display text-32md">
			{children}
		</h2>
	);
}
