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

/** The focused element's box, and the areas it has to stay inside: the window,
 * then each ancestor's padding box with the axes that it clips. Nothing outside
 * a fixed box clips it. The walk stops short of the body, which clips nothing on
 * this site. */
export function focusAreas() {
	const focused = document.activeElement;
	if (!focused || focused === document.body) return null;
	const around: Element[] = [];
	for (
		let element = focused;
		element.parentElement &&
		element.parentElement !== document.body &&
		getComputedStyle(element).position !== "fixed";
		element = element.parentElement
	)
		around.push(element.parentElement);

	const clipping = around.map((element) => {
		const { overflowX, overflowY } = getComputedStyle(element);
		const { left, top } = element.getBoundingClientRect();
		const { clientLeft, clientTop, clientWidth, clientHeight } = element;
		return {
			what: [element.tagName.toLowerCase(), element.getAttribute("class")]
				.filter(Boolean)
				.join("."),
			clipsX: overflowX !== "visible",
			clipsY: overflowY !== "visible",
			left: left + clientLeft,
			top: top + clientTop,
			right: left + clientLeft + clientWidth,
			bottom: top + clientTop + clientHeight,
		};
	});
	const { clientWidth: right, clientHeight: bottom } = document.documentElement;
	const windowArea = { what: "the window", clipsX: true, clipsY: true };
	const label = focused.getAttribute("aria-label") ?? focused.textContent;
	const { x, y, width, height } = focused.getBoundingClientRect();
	return {
		name: `${focused.tagName.toLowerCase()} "${label?.trim().slice(0, 40)}"`,
		box: { left: x, top: y, right: x + width, bottom: y + height },
		areas: [{ ...windowArea, left: 0, top: 0, right, bottom }, ...clipping],
	};
}

/** What is sticky or fixed over the focused element. Hit tests, so stacking
 * order counts: a 3 by 3 grid 1px inside its box. */
export function focusCovers() {
	const focused = document.activeElement;
	if (!focused) return [];
	const box = focused.getBoundingClientRect();

	/** Among `hit` and its ancestors, short of one that holds the focus. */
	function pinnedOver(hit: Element | null) {
		const apart: Element[] = [];
		for (let e = hit; e && !e.contains(focused); e = e.parentElement)
			apart.push(e);
		return apart.find((e) =>
			/^(sticky|fixed)$/.test(getComputedStyle(e).position),
		);
	}

	const xs = [box.left + 1, box.left + box.width / 2, box.right - 1];
	const ys = [box.top + 1, box.top + box.height / 2, box.bottom - 1];
	const hits = xs.flatMap((x) =>
		ys.map((y) => pinnedOver(document.elementFromPoint(x, y))),
	);
	return [...new Set(hits.filter((hit) => hit !== undefined))].map((cover) => {
		const over = cover.getBoundingClientRect();
		const wide =
			Math.min(box.right, over.right) - Math.max(box.left, over.left);
		const high =
			Math.min(box.bottom, over.bottom) - Math.max(box.top, over.top);
		const what = [cover.tagName.toLowerCase(), cover.getAttribute("class")]
			.filter(Boolean)
			.join(".");
		return `covered by ${what} over ${Math.round(wide)} by ${Math.round(high)}px`;
	});
}
