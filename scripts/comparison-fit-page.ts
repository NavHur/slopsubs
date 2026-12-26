// Page-side reads for check-comparison-fit. Each exported function is serialized
// into the page, so it calls only what it declares.

export function showsComparison(): boolean {
	const table = document.querySelector("[data-point-card] table");
	const headings = [...(table?.querySelectorAll("thead th") ?? [])];
	return headings.some((th) => th.textContent === "Change");
}

/** The shown table's spill past the room inside its card, if any. */
export function spillProblems(): string[] {
	const card = document.querySelector("[data-point-card]");
	const table = card?.querySelector("table");
	if (!card || !table) throw new Error("The comparison table has no card");
	const { paddingLeft, paddingRight } = getComputedStyle(card);
	const padding =
		Number.parseFloat(paddingLeft) + Number.parseFloat(paddingRight);
	const room = card.clientWidth - padding;
	return table.scrollWidth > room
		? [`table is ${table.scrollWidth}px in ${room}px of card`]
		: [];
}

/** A row is as tall as its wrapped label, so count each text's own lines. */
export function lineBreakProblems(): string[] {
	const table = document.querySelector("[data-point-card] table");
	if (!table) throw new Error("No comparison table");
	const texts = document.evaluate(
		"./tbody//td//text()",
		table,
		null,
		XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
		null,
	);
	const length = texts.snapshotLength;
	const nodes = Array.from({ length }, (_, i) => texts.snapshotItem(i));
	return nodes.flatMap((node) => {
		if (!node) return [];
		const text = document.createRange();
		text.selectNodeContents(node);
		return text.getClientRects().length > 1
			? [`"${text.toString()}" breaks over two lines`]
			: [];
	});
}

/** The centre of a point under `card` that still takes the pointer. */
export function coveredPoint(
	card: HTMLElement,
	{ points, pinned }: { points: string; pinned: number },
) {
	const cardBox = card.getBoundingClientRect();
	const controls = Array.from(card.querySelectorAll("a, button"));
	const dots = Array.from(document.querySelectorAll(points));
	function hoverable(dot: Element) {
		const circle = dot.querySelector("circle");
		if (!circle) throw new Error("A point has no circle");
		const box = circle.getBoundingClientRect();
		const x = box.x + box.width / 2;
		const y = box.y + box.height / 2;
		function holdsCentre(rect: DOMRect) {
			const { left, right, top, bottom } = rect;
			return Math.max(left - x, x - right, top - y, y - bottom) < 0;
		}
		const covered =
			holdsCentre(cardBox) &&
			!controls.some((c) => holdsCentre(c.getBoundingClientRect()));
		const underneath = document
			.elementsFromPoint(x, y)
			.find((el) => !card.contains(el));
		return covered && underneath?.closest(points) === dot ? { x, y } : null;
	}
	return dots.toSpliced(pinned, 1).map(hoverable).find(Boolean) ?? null;
}
