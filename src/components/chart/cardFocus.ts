import type { ValuePoint } from "#/domain/value";
import { pointKey } from "./focusState";
import { rovingItem } from "./rovingFocus";

/** Whether the keyboard is on a control in a point's card. */
export function isKeyboardInCard(): boolean {
	return document.querySelector("[data-point-card] :focus-visible") !== null;
}

/** Moves the focus from inside `point`'s card to the point, or it would go
 * with the card. */
export function leaveCard(point: ValuePoint): void {
	if (!document.activeElement?.closest("[data-point-card]")) return;
	rovingItem(pointKey(point))?.focus({ preventScroll: true });
}

/** Scrolls to all of a point or model name: to the ring or text inside, since
 * older Firefox ignores a scroll to an SVG group. */
export function scrollToItem(item: Element) {
	const drawn = item.querySelector("circle, text") ?? item;
	drawn.scrollIntoView({ block: "nearest" });
}

/**
 * Scrolls as far as it takes to see what a press or Escape leaves, once that is
 * drawn: the card it opened under the plot, or else the point the keyboard is
 * on. A pin that a link brings leaves the page where the link landed.
 */
export function revealSoon(): void {
	requestAnimationFrame(() => {
		const card = document.querySelector('[data-point-card="under"]');
		const item = document.querySelector("[data-roving-key]:focus-visible");
		if (card) card.scrollIntoView({ block: "nearest" });
		else if (item) scrollToItem(item);
	});
}
