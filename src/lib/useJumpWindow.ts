import { useEffect, useRef } from "react";

/** Longest a smooth scroll to a section takes; the scroll spy waits it out. */
const JUMP_MS = 1000;

/** Keys that scroll the page. */
const SCROLL_KEYS: ReadonlySet<string> = new Set([
	"ArrowUp",
	"ArrowDown",
	"PageUp",
	"PageDown",
	"Home",
	"End",
	" ",
]);

/** Calls `onScroll` when the reader scrolls `sections`, what scrolls them, by
 * wheel, touch or key; returns the stop. */
function onReaderScroll(sections: Node, onScroll: () => void) {
	// A widget that takes the input for itself prevents its default, and the
	// sidebar is a scroller of its own.
	function onInput(event: Event) {
		const { target, defaultPrevented } = event;
		const inSections = target instanceof Node && sections.contains(target);
		if (inSections && !defaultPrevented) onScroll();
	}
	function onKeyDown(event: KeyboardEvent) {
		if (SCROLL_KEYS.has(event.key)) onInput(event);
	}
	// Bubble phase, so a widget's own handler has run by now.
	const options = { passive: true };
	window.addEventListener("wheel", onInput, options);
	window.addEventListener("touchmove", onInput, options);
	window.addEventListener("keydown", onKeyDown, options);
	return () => {
		window.removeEventListener("wheel", onInput);
		window.removeEventListener("touchmove", onInput);
		window.removeEventListener("keydown", onKeyDown);
	};
}

type Jump = {
	/** The scroller holding the sections, or the document. */
	sections: Node;
	/** The reader scrolled the sections before the window ran out. */
	onInterrupted: () => void;
	/** The window ran out. */
	onExpired: () => void;
};

/**
 * A window after a jump that lasts JUMP_MS, cleared if the page unmounts. The
 * reader scrolling the sections ends it early, since that stops the jump's
 * own scroll.
 */
export function useJumpWindow() {
	const close = useRef<(() => void) | null>(null);
	useEffect(() => () => close.current?.(), []);
	return {
		isOpen: () => close.current !== null,
		begin: ({ sections, onInterrupted, onExpired }: Jump) => {
			close.current?.();
			const timer = window.setTimeout(() => {
				close.current?.();
				onExpired();
			}, JUMP_MS);
			const stopListening = onReaderScroll(sections, () => {
				close.current?.();
				onInterrupted();
			});
			close.current = () => {
				close.current = null;
				window.clearTimeout(timer);
				stopListening();
			};
		},
	};
}
