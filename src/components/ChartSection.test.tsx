// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as Effect from "effect/Effect";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { exportChartPng } from "#/lib/chart-export";
import { type PagePlot, type PlottedChart, pagePlot } from "#/lib/pagePlot";
import { type ChartView, parseViewSearch, type ViewSearch } from "#/lib/view";
import { RankedSection } from "./RankedSection";
import { TasksSection } from "./TasksSection";
import { TradeoffSection } from "./TradeoffSection";
import { ValueSection } from "./ValueSection";

vi.mock("#/lib/chart-export", async (importOriginal) => ({
	...(await importOriginal<typeof import("#/lib/chart-export")>()),
	exportChartPng: vi.fn(() => Effect.void),
}));

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

const { tabLabel } = BENCHMARK_VIEWS.intelligence;
const ignoreChange = () => {};

/** Each chart's section as the page renders it, and the PNG it exports on
 * the default page, which plots the intelligence benchmark. */
const SECTIONS: {
	chart: PlottedChart;
	section: (plot: PagePlot, view: ChartView) => ReactElement;
	/** A link on which the chart draws nothing. */
	emptyOn: Partial<ViewSearch>;
	title: string;
	fileName: string;
}[] = [
	{
		chart: "cost-vs-score",
		section: ({ charts, pricings }, view) => (
			<ValueSection
				plot={charts["cost-vs-score"]}
				pricings={[...pricings.values()]}
				view={view}
				onViewChange={ignoreChange}
			/>
		),
		emptyOn: { plans: [] },
		title: BENCHMARK_VIEWS.intelligence.chartTitle,
		fileName: "slopsubs-effective-cost-intelligence.png",
	},
	{
		chart: "tradeoffs",
		section: ({ charts, pricings }, view) => (
			<TradeoffSection
				plot={charts.tradeoffs}
				pricings={[...pricings.values()]}
				view={BENCHMARK_VIEWS[view.benchmark]}
			/>
		),
		emptyOn: { benchmark: "frontiercode" },
		title: `Cost, time and ${tabLabel} score`,
		fileName: "slopsubs-tradeoffs-intelligence.png",
	},
	{
		chart: "tasks-per-week",
		section: ({ charts }, view) => (
			<TasksSection
				plot={charts["tasks-per-week"]}
				benchmark={BENCHMARK_VIEWS[view.benchmark]}
			/>
		),
		emptyOn: { plans: [] },
		title: `${tabLabel} tasks per week on each plan`,
		fileName: "slopsubs-tasks-per-week-intelligence.png",
	},
	{
		chart: "ranked-cost",
		section: ({ charts }, view) => (
			<RankedSection
				plot={charts["ranked-cost"]}
				view={view}
				onViewChange={ignoreChange}
			/>
		),
		emptyOn: { plans: [] },
		title: `Effective cost per ${tabLabel} task, cheapest first`,
		fileName: "slopsubs-ranked-cost-intelligence.png",
	},
];

/** The section for a link's search, mounted, and its page plot. */
function mount(
	{ section }: (typeof SECTIONS)[number],
	search: Partial<ViewSearch>,
) {
	const view = parseViewSearch(search);
	const plot = pagePlot(view);
	const { container } = render(section(plot, view));
	const root = container.querySelector("section");
	if (!root) throw new Error("no section rendered");
	return { plot, root };
}

const downloadButton = () =>
	screen.getByRole<HTMLButtonElement>("button", { name: "Download PNG" });

/** A drawn chart marks its root with its laid-out width, for the PNG. */
const drawnChart = (root: Element) => root.querySelector("[data-chart-width]");

describe.each(SECTIONS)("the $chart section", (entry) => {
	it("says why its chart is empty, draws nothing and turns its export off", () => {
		const { plot, root } = mount(entry, entry.emptyOn);
		const chart = plot.charts[entry.chart];
		if (chart.kind !== "empty") throw new Error(`${entry.chart} draws`);
		expect(root.textContent).toContain(chart.reason);
		expect(drawnChart(root)).toBeNull();
		expect(downloadButton().disabled).toBe(true);
	});

	it("draws what its entry holds and exports it under its title and file name", () => {
		const { plot, root } = mount(entry, {});
		expect(plot.charts[entry.chart].kind).toBe("draws");
		expect(drawnChart(root)).not.toBeNull();
		fireEvent.click(downloadButton());
		expect(exportChartPng).toHaveBeenCalledOnce();
		expect(exportChartPng).toHaveBeenCalledWith(
			expect.objectContaining({
				title: entry.title,
				fileName: entry.fileName,
			}),
		);
	});
});

describe("the cost-vs-score section", () => {
	it("forgets a pinned model once its chart empties and draws again", () => {
		const [value] = SECTIONS;
		const sectionOn = (search: Partial<ViewSearch>) => {
			const view = parseViewSearch(search);
			return value.section(pagePlot(view), view);
		};
		const { rerender } = render(sectionOn({}));
		const [tag] = screen.getAllByRole("button", { name: /^Highlight / });
		const name = tag.getAttribute("aria-label") ?? "";
		fireEvent.click(tag);
		expect(tag.getAttribute("aria-pressed")).toBe("true");

		rerender(sectionOn(value.emptyOn));
		expect(screen.queryAllByRole("button", { name: /^Highlight / })).toEqual(
			[],
		);

		rerender(sectionOn({}));
		const redrawn = screen.getByRole("button", { name });
		expect(redrawn.getAttribute("aria-pressed")).toBe("false");
	});
});
