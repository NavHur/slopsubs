import { useHydrated } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import { DRAWN_PARAMS } from "#/lib/view";

/**
 * Runs in <head> before first paint. A link that sets a drawn param gets
 * `data-view-pending` on <html>, which hides the prerendered default view
 * (laid out, not shown) until the link's own view renders; see styles.css.
 */
export const PENDING_VIEW_SCRIPT = `var p=new URLSearchParams(location.search);if(${JSON.stringify(DRAWN_PARAMS)}.some(function(k){return p.has(k)}))document.documentElement.dataset.viewPending=""`;

/**
 * Once the link's view has rendered and its charts have measured themselves,
 * runs `settle` (the jump to the linked section), then shows the page. The
 * page calls it once: the jump has to wait for whatever the link adds above
 * its section, such as a quiz result, or the section ends up below the nav.
 * Chrome counts an element that moves in the frame it is shown as a layout
 * shift, so the new layout is painted once while still hidden, then shown
 * where it settled.
 */
export function useSettleLinkedView(settle: () => void) {
	useSettleWhenHydrated(settle, useHydrated());
}

/** useSettleLinkedView for a page whose hydration the caller tracks. */
export function useSettleWhenHydrated(settle: () => void, hydrated: boolean) {
	const onSettled = useEffectEvent(settle);
	useEffect(() => {
		if (!hydrated) return undefined;
		let frame = requestAnimationFrame(() => {
			frame = requestAnimationFrame(() => {
				onSettled();
				delete document.documentElement.dataset.viewPending;
			});
		});
		return () => cancelAnimationFrame(frame);
	}, [hydrated]);
}

/**
 * The part of the view to render. The page is prerendered once, with the
 * default view, so hydration must render `prerendered`, that part of it, too;
 * the link's own view follows straight after, and the page shows once it
 * settles; see useSettleLinkedView.
 */
export function useRenderedView<T>(linked: T, prerendered: T): T {
	return useHydrated() ? linked : prerendered;
}
