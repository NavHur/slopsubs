import {
	type RouterHistory,
	useHydrated,
	useRouter,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";

/** The link pressed last at each history entry, to find it again on the way
 * back. */
const lastPressed = new Map<string, { href: string; words: string }>();
/** Whether the browser's Back or Forward opened the page. */
let returning = false;

/** The history entry that shows. Its place alone is reused by a new branch, and
 * its address by a second visit. */
function entryOf({ location }: RouterHistory): string {
	const { __TSR_index: place } = location.state;
	return `${place} ${location.href}`;
}

/** Notes the links pressed at each entry, and how the next page is opened. */
function followSteps(history: RouterHistory): () => void {
	function onPress({ target }: MouseEvent) {
		const link = target instanceof Element && target.closest("a");
		if (!link) return;
		const { href, textContent: words } = link;
		lastPressed.set(entryOf(history), { href, words });
	}
	document.addEventListener("click", onPress, { capture: true });
	const unsubscribe = history.subscribe(({ action: { type } }) => {
		if (type !== "REPLACE") returning = type !== "PUSH";
	});
	return () => {
		document.removeEventListener("click", onPress, { capture: true });
		unsubscribe();
	};
}

/** The link that led away from this entry, once the visitor is back at it. */
function leftThrough(entry: string): HTMLElement | undefined {
	const pressed = returning && lastPressed.get(entry);
	if (!pressed) return undefined;
	return [...document.links].find(
		(link) => link.href === pressed.href && link.textContent === pressed.words,
	);
}

/**
 * Moves the focus when a link in the site opened a page, to its heading, or
 * when the visitor came back to it, to the link they left through. Says whether
 * either happened. The browser does nothing by itself then: what had the focus
 * is gone, and a screen reader isn't told of the new page.
 */
export function useArrivalFocus(headingId: string): boolean {
	const [openedInPlace] = useState(useHydrated());
	const { history } = useRouter();
	useEffect(() => {
		if (!openedInPlace) return;
		const target =
			leftThrough(entryOf(history)) ?? document.getElementById(headingId);
		target?.focus({ preventScroll: true });
	}, [openedInPlace, headingId, history]);
	useEffect(() => followSteps(history), [history]);
	return openedInPlace;
}
