import type { ReactNode } from "react";
import type { PinnableChart } from "#/lib/view";
import { useLinkedPins } from "#/lib/viewRoute";
import type { PinLink } from "./chart/pinLink";

/** Hands `children` the chart's pins as the page's link holds them. */
export function RouteLinkedPins({
	chart,
	children,
}: {
	chart: PinnableChart;
	children: (link: PinLink) => ReactNode;
}) {
	return children(useLinkedPins(chart));
}
