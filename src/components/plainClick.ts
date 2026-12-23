import type { MouseEvent } from "react";

/** Whether a click is a plain left click the page handles itself. */
export function isPlainPrimaryClick(
	event: Pick<
		MouseEvent,
		| "button"
		| "metaKey"
		| "ctrlKey"
		| "shiftKey"
		| "altKey"
		| "defaultPrevented"
	>,
): boolean {
	if (event.defaultPrevented || event.button !== 0) return false;
	return !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
}
