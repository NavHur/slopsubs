// Page-side layout checks for complexity-smoke. Each exported function is
// serialized into the page, so it calls only what it declares.

export function headerFailures(id: string) {
	const section = document.querySelector(`main section#${id}`);
	if (!section) return [`${id}: missing section`];
	const title = section.querySelector("h2");
	const link = [...section.querySelectorAll("button")].find(
		(button) =>
			/^(Copy|Share) link$/i.test(button.innerText.trim()) &&
			button.checkVisibility(),
	);
	if (!title?.checkVisibility()) return [`${id}: missing heading`];
	if (!link) return [`${id}: missing link`];
	const titleBox = title.getBoundingClientRect();
	const linkBox = link.getBoundingClientRect();
	return titleBox.top < linkBox.bottom && linkBox.top < titleBox.bottom
		? []
		: [`${id}: wrapped link`];
}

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

export function offCentreResultItems(
	change: Element,
	{ layout }: { layout: "single-row" | "wrapping" },
) {
	const row = change.parentElement;
	const summary = row?.querySelector(":scope > p");
	const action = [...(row?.querySelectorAll(":scope > button") ?? [])].find(
		(button) => button.textContent?.endsWith("in the charts"),
	);
	if (!summary?.checkVisibility() || !summary.textContent?.trim())
		return ["Missing quiz summary"];
	if (!action?.checkVisibility()) return ["Missing chart action"];
	const items = [summary, change, action].map((item) => {
		const box = item.getBoundingClientRect();
		const name = item.textContent?.slice(0, 20) ?? "";
		return { name, box, centre: box.top + box.height / 2 };
	});
	return items.flatMap((a, i) =>
		items
			.slice(i + 1)
			.filter(
				(b) =>
					(layout === "single-row" ||
						(a.box.top < b.box.bottom && b.box.top < a.box.bottom)) &&
					Math.abs(a.centre - b.centre) > 1,
			)
			.map((b) => `${a.name} / ${b.name}`),
	);
}
