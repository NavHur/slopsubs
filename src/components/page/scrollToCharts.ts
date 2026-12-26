import type { PinnableChart } from "#/lib/view";
import { CHARTS_ID } from "./anchors";

/** Puts the charts at the top of the window, at once. */
export function jumpToCharts(): void {
	document.getElementById(CHARTS_ID)?.scrollIntoView({ behavior: "instant" });
}

/** Scrolls to the charts and moves focus to the open one's heading. */
export function goToChart(chart: PinnableChart): void {
	document.getElementById(CHARTS_ID)?.scrollIntoView();
	document.getElementById(`${chart}-title`)?.focus({ preventScroll: true });
}

/** Whether this page load restores one the visitor was already on, whose
 * scroll position the browser puts back itself. */
export function isReturning(): boolean {
	return performance
		.getEntriesByType("navigation")
		.some((entry) => "type" in entry && entry.type !== "navigate");
}
