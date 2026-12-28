const NOTE = "px-(--gutter) py-3 text-18md font-bold whitespace-normal";

/** What the prerendered page says while its scripts can't run: that it shows
 * the example week, and not what a link holds (see styles.css). */
export function UnloadedNotes() {
	return (
		<>
			<output
				className={`link-failed label border-t-(length:--plank) border-ink ${NOTE}`}
			>
				This link didn&apos;t load all the way, so the page shows its example
				week. Reload it to try again.
			</output>
			<noscript className="basis-full">
				<p className={`plank ${NOTE}`}>
					Without JavaScript, this page can only show its example week.
				</p>
			</noscript>
		</>
	);
}
