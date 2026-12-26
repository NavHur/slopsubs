import { vi } from "vite-plus/test";
import type { PagePlot } from "#/lib/pagePlot";
import type { ChartView } from "#/lib/view";
import type { ChartFrame } from "./ChartSection";

/** What the page hands a chart's section, for a view and its plot. */
export function testFrame(
	plot: PagePlot,
	view: ChartView,
	overrides: Partial<ChartFrame> = {},
): ChartFrame {
	return {
		pricings: [...plot.pricings.values()],
		view,
		onViewChange: vi.fn<() => void>(),
		sentence: <p>What this chart shows.</p>,
		undrawn: [],
		...overrides,
	};
}
