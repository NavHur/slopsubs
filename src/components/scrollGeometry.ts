/** Which ends of a row still hide content past its edge. */
export type Overflow = { start: boolean; end: boolean };

/** Within this many pixels of an edge, the row counts as scrolled to it. */
const EDGE_SLACK_PX = 2;
/** Width of the faded band at a hiding edge; the mask and the reveal share it. */
export const FADE_PX = 24;
/** Pixels in one line of a line-mode wheel step (deltaMode 1). */
const WHEEL_LINE_PX = 16;

export function overflowOf(row: HTMLElement): Overflow {
	const maxScroll = row.scrollWidth - row.clientWidth;
	return {
		start: row.scrollLeft > EDGE_SLACK_PX,
		end: row.scrollLeft < maxScroll - EDGE_SLACK_PX,
	};
}

type Reveal = {
	left: number;
	width: number;
	scrollLeft: number;
	clientWidth: number;
	margin: number;
};

/**
 * The scrollLeft that puts a control fully inside the row, `margin` clear of
 * both edges, or the current one if it already is. The browser clamps the
 * result to the scrollable range, so a first or last control (no fade on
 * that side) lands flush.
 */
export function revealScrollLeft(r: Reveal): number {
	const right = r.left + r.width;
	if (r.left < r.scrollLeft + r.margin) return Math.max(0, r.left - r.margin);
	if (right > r.scrollLeft + r.clientWidth - r.margin)
		return right + r.margin - r.clientWidth;
	return r.scrollLeft;
}

type WheelStep = Pick<
	WheelEvent,
	"deltaX" | "deltaY" | "deltaMode" | "ctrlKey"
>;
type RowScroll = Pick<
	HTMLElement,
	"scrollLeft" | "scrollWidth" | "clientWidth"
>;

/**
 * The scrollLeft a vertical wheel step moves the row to, or null when the
 * step is not the row's: a pinch, a sideways gesture (the browser scrolls
 * the row natively), or a push past an end the row has reached, which goes
 * on to scroll the page.
 */
export function wheelScrollLeft(
	step: WheelStep,
	row: RowScroll,
): number | null {
	if (step.ctrlKey || Math.abs(step.deltaX) >= Math.abs(step.deltaY))
		return null;
	const unitPx = [1, WHEEL_LINE_PX, row.clientWidth][step.deltaMode] ?? 1;
	const maxScroll = Math.max(0, row.scrollWidth - row.clientWidth);
	const next = Math.min(
		maxScroll,
		Math.max(0, row.scrollLeft + step.deltaY * unitPx),
	);
	return Math.abs(next - row.scrollLeft) < 1 ? null : next;
}

/** Reuses unchanged edges so a scroll event does not cause another render. */
export function reuseOverflow(previous: Overflow, next: Overflow): Overflow {
	return previous.start === next.start && previous.end === next.end
		? previous
		: next;
}
