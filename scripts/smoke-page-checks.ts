// Page-side checks for complexity-smoke. Each exported function is serialized
// into the page, so it calls only what it declares.

/** The 3D chart's axis labels without the halo, in the page's color, that keeps
 * them legible over its lines. */
export function axisHaloFailures() {
	const chart = document.querySelector('[aria-roledescription="3D chart"]');
	if (!chart) return ["Missing 3D chart"];
	const labels = [...chart.querySelectorAll("text")].filter(
		(label) => !label.closest("[role=button]"),
	);
	if (!labels.length) return ["Missing axis labels"];
	const { backgroundColor } = getComputedStyle(document.body);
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
