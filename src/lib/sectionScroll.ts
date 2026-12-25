/**
 * Whether the scroller rests where a jump to section `id` leaves it: its top
 * at its scroll margin, or lower once nothing more scrolls.
 */
export function restsAt(id: string, scroller: EventTarget, atEnd: boolean) {
	const section = document.getElementById(id);
	if (!section) return false;
	const top =
		scroller instanceof Element
			? scroller.getBoundingClientRect().top + scroller.clientTop
			: 0;
	const margin = Number.parseFloat(getComputedStyle(section).scrollMarginTop);
	const below = section.getBoundingClientRect().top - top - (margin || 0);
	return Math.abs(below) <= 1 || (atEnd && below > 0);
}

/** Calls `start` at the first scroll of `target`; returns the stop. */
export function onFirstSectionScroll(
	target: () => EventTarget,
	start: () => void,
) {
	function stop() {
		window.removeEventListener("scroll", onScroll, true);
	}
	function onScroll(event: Event) {
		if (event.target !== target()) return;
		stop();
		start();
	}
	window.addEventListener("scroll", onScroll, { capture: true, passive: true });
	return stop;
}
