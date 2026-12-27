import { useHydrated } from "@tanstack/react-router";
import { useEffect, useState } from "react";

/**
 * Moves the focus to a page's heading when a link in the site opened it, and
 * says whether one did. The browser does nothing by itself then: the pressed
 * link is gone, and a screen reader isn't told of the new page.
 */
export function useArrivalFocus(headingId: string): boolean {
	const [openedInPlace] = useState(useHydrated());
	useEffect(() => {
		if (!openedInPlace) return;
		document.getElementById(headingId)?.focus({ preventScroll: true });
	}, [openedInPlace, headingId]);
	return openedInPlace;
}
