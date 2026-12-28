// Page-side checks for complexity-smoke. Each exported function is serialized
// into the page, so it calls only what it declares.

/** The 3D chart's axis labels without the paper-colored halo that keeps them
 * legible over its lines. */
export function axisHaloFailures() {
	const chart = document.querySelector('[aria-roledescription="3D chart"]');
	const paper = chart?.closest(".paper");
	if (!chart || !paper) return ["Missing 3D chart"];
	const labels = [...chart.querySelectorAll("text")].filter(
		(label) => !label.closest("[role=button]"),
	);
	if (!labels.length) return ["Missing axis labels"];
	const { backgroundColor } = getComputedStyle(paper);
	return labels.flatMap((label) => {
		const { stroke, strokeWidth, paintOrder } = getComputedStyle(label);
		return stroke === backgroundColor &&
			strokeWidth === "4px" &&
			paintOrder === "stroke"
			? []
			: [
					`${label.textContent}: ${stroke} ${strokeWidth} ${paintOrder}, expected ${backgroundColor} 4px stroke`,
				];
	});
}
