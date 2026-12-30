/** The way past what comes first. */
export function SkipLinks({
	headingId,
}: {
	/** The ID of the page's heading. */
	headingId: string;
}) {
	return (
		<a href={`#${headingId}`} className="skip-link label">
			Skip to the comparison
		</a>
	);
}
