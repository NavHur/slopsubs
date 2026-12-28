import { CHARTS_ID } from "./anchors";

/** Puts the charts at the top of the window, at once. */
export function jumpToCharts(): void {
	document.getElementById(CHARTS_ID)?.scrollIntoView({ behavior: "instant" });
}

/** Whether this page load restores one the visitor was already on, whose
 * scroll position the browser puts back itself. */
export function isReturning(): boolean {
	return performance
		.getEntriesByType("navigation")
		.some((entry) => "type" in entry && entry.type !== "navigate");
}
