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

/** Calls `onScroll` when the reader scrolls by wheel, touch or key; returns
 * the stop. */
function onReaderScroll(onScroll: () => void) {
	function onKeyDown(event: KeyboardEvent) {
		if (SCROLL_KEYS.has(event.key)) onScroll();
	}
	const options = { capture: true, passive: true };
	window.addEventListener("wheel", onScroll, options);
	window.addEventListener("touchmove", onScroll, options);
	window.addEventListener("keydown", onKeyDown, options);
	return () => {
		window.removeEventListener("wheel", onScroll, options);
		window.removeEventListener("touchmove", onScroll, options);
		window.removeEventListener("keydown", onKeyDown, options);
	};
}

/**
 * A window after a jump that lasts JUMP_MS, cleared if the page unmounts. The
 * reader scrolling ends it early, since that stops the jump's own scroll.
 */
export function useJumpWindow() {
	const close = useRef<(() => void) | null>(null);
	useEffect(() => () => close.current?.(), []);
	return {
		isOpen: () => close.current !== null,
		begin: (onInterrupted: () => void) => {
			close.current?.();
			const timer = window.setTimeout(() => close.current?.(), JUMP_MS);
			const stopListening = onReaderScroll(() => {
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
