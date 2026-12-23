import type { RefObject } from "react";

/** Whether an event's target sits inside `root`. */
function isInside(root: Element | null, target: EventTarget | null) {
	return target instanceof Node && !!root?.contains(target);
}

/** Watches dismissal while the disclosure is open; refs are read at event time. */
export function observeDismissal(
	root: RefObject<Element | null>,
	trigger: RefObject<HTMLElement | null>,
	close: () => void,
) {
	function closeOutside(event: Event) {
		if (!isInside(root.current, event.target)) close();
	}
	function onKeyDown(event: KeyboardEvent) {
		if (event.key !== "Escape") return;
		// Stop at the document so the chart's window listener keeps its pin.
		event.stopPropagation();
		close();
		trigger.current?.focus();
	}
	document.addEventListener("pointerdown", closeOutside);
	document.addEventListener("focusin", closeOutside);
	document.addEventListener("keydown", onKeyDown);
	return () => {
		document.removeEventListener("pointerdown", closeOutside);
		document.removeEventListener("focusin", closeOutside);
		document.removeEventListener("keydown", onKeyDown);
	};
}
