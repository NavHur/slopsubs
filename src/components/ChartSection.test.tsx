// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as Effect from "effect/Effect";
import * as Struct from "effect/Struct";
import type { ReactElement, ReactNode } from "react";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	expectTypeOf,
	it,
	onTestFinished,
	vi,
} from "vite-plus/test";
import { leaderboards, plans } from "#/data";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { exportChartPng } from "#/lib/chart-export";
import { COVERED_FAMILIES, familyName } from "#/lib/families";
import type { ChartPlot, PagePlot } from "#/lib/pagePlot";
import {
	CHART_NAMES,
	type LinkedPins,
	NO_LINKED_PINS,
	type PinnableChart,
	parseViewSearch,
	type ViewSearch,
} from "#/lib/view";
import { viewPlot } from "#/lib/viewPlotFixture";
import type { PinLink } from "./chart/pinLink";
import { testFrame } from "./chartFrameFixture";
import type { ChartFrame, ChartSection } from "./ChartSection";
import { ChartServicesContext } from "./chartServices";
import {
	expectNothingPinned,
	expectPinsForgotten,
	openPointDetails,
	pinWithDetails,
} from "./pinSteps";
import { fixturePlans, PROMOTED_PLAN_ID } from "./promoFixture";
import { RankedSection } from "./RankedSection";
import { TasksSection } from "./TasksSection";
import { TradeoffSection } from "./TradeoffSection";
import { ValueSection } from "./ValueSection";

const useLinkedPins = vi.fn<(chart: PinnableChart) => PinLink>();
const services = {
	LinkedPins: ({
		chart,
		children,
	}: {
		chart: PinnableChart;
		children: (link: PinLink) => ReactNode;
	}) => children(useLinkedPins(chart)),
	exportChartPng: vi.fn<typeof exportChartPng>(),
};
function unpinned() {
	return { ...NO_LINKED_PINS, onChange: vi.fn<() => void>() };
}
function WithServices({ children }: { children: ReactNode }) {
	return (
		<ChartServicesContext value={services}>{children}</ChartServicesContext>
	);
}
beforeEach(() => {
	useLinkedPins.mockImplementation(unpinned);
	services.exportChartPng.mockImplementation(() => Effect.void);
});
afterEach(() => {
	cleanup();
	vi.resetAllMocks();
});

const { tabLabel } = BENCHMARK_VIEWS.intelligence;
const PROMO_NOTE = "Includes usage promotions.";

function first<T>(plot: ChartPlot<T>) {
	if (plot.kind !== "draws") throw new Error(plot.reason);
	return plot.drawn[0];
}

it("rejects a tasks plot for the ranked section", () => {
	type RankedProps = Parameters<typeof ChartSection<"ranked-cost">>[0];
	expectTypeOf<PagePlot["charts"]["tasks-per-week"]>().not.toExtend<
		RankedProps["plot"]
	>();
});

/** Each chart's section as the page renders it, and the PNG it exports on
 * the default page, which plots the intelligence benchmark. */
const SECTIONS: {
	chart: PinnableChart;
	label: (plot: PagePlot) => string;
	section: (plot: PagePlot, frame: ChartFrame) => ReactElement;
	/** A link on which the chart draws nothing. */
	emptyOn: Partial<ViewSearch>;
	title: string;
	fileName: string;
}[] = [
	{
		chart: "cost-vs-score",
		label: ({ charts }) => familyName(first(charts["cost-vs-score"]).modelId),
		section: ({ charts }, frame) => (
			<ValueSection plot={charts["cost-vs-score"]} frame={frame} />
		),
		emptyOn: { plans: [] },
		title: BENCHMARK_VIEWS.intelligence.chartTitle,
		fileName: "slopsubs-effective-cost-intelligence.png",
	},
	{
		chart: "tradeoffs",
		label: ({ charts }) => familyName(first(charts.tradeoffs).modelId),
		section: ({ charts }, frame) => (
			<TradeoffSection
				plot={charts.tradeoffs}
				frame={frame}
				camera={{ linked: undefined, write: vi.fn<() => void>() }}
			/>
		),
		emptyOn: { benchmark: "frontiercode" },
		title: `Cost, time and ${tabLabel} score`,
		fileName: "slopsubs-tradeoffs-intelligence.png",
	},
	{
		chart: "tasks-per-week",
		label: ({ charts }) => first(charts["tasks-per-week"]).plan.label,
		section: ({ charts }, frame) => (
			<TasksSection plot={charts["tasks-per-week"]} frame={frame} />
		),
		emptyOn: { plans: [] },
		title: `${tabLabel} tasks per week on each plan`,
		fileName: "slopsubs-tasks-per-week-intelligence.png",
	},
	{
		chart: "ranked-cost",
		label: ({ charts }) => familyName(first(charts["ranked-cost"]).family),
		section: ({ charts }, frame) => (
			<RankedSection plot={charts["ranked-cost"]} frame={frame} />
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
	overrides: Partial<ChartFrame> = {},
) {
	const view = parseViewSearch(search);
	const plot = viewPlot(view, fixturePlans(view.promos));
	const frame = testFrame(plot, view, overrides);
	const { container } = render(section(plot, frame), {
		wrapper: WithServices,
	});
	const root = container.querySelector("section");
	if (!root) throw new Error("no section rendered");
	return { plot, root };
}

function downloadButton() {
	return screen.getByRole<HTMLButtonElement>("button", {
		name: "Download PNG",
	});
}

/** A drawn chart marks its root with its laid-out width, for the PNG. */
function drawnChart(root: Element) {
	return root.querySelector("[data-chart-width]");
}
function plotTags(root: Element) {
	const svg = drawnChart(root)?.querySelector('svg[role="group"]');
	if (!svg) throw new Error("Expected a drawn chart with an SVG");
	return svg.textContent;
}

describe.each(SECTIONS)("the $chart section", (entry) => {
	it("says why its chart is empty, draws nothing and turns its export off", () => {
		const { plot, root } = mount(entry, entry.emptyOn);
		const chart = plot.charts[entry.chart];
		if (chart.kind !== "empty") throw new Error(`${entry.chart} draws`);
		expect(root.textContent).toContain(chart.reason);
		expect(drawnChart(root)).toBeNull();
		expect(downloadButton().disabled).toBe(true);
	});

	it("is headed by the name on its tab", () => {
		mount(entry, {});
		expect(
			screen.getByRole("heading", { name: CHART_NAMES[entry.chart] }),
		).toBeTruthy();
	});

	it("says what it shows and which picked models it leaves out, drawn or empty", () => {
		const said = "What this draws.";
		const undrawn = "Not in the picked plans: Some Model.";
		for (const search of [{}, entry.emptyOn]) {
			mount(entry, search, { sentence: <p>{said}</p>, undrawn: [undrawn] });
			expect(screen.getByText(said)).toBeTruthy();
			expect(screen.getByText(undrawn)).toBeTruthy();
			cleanup();
		}
	});

	it("draws what its entry holds and exports it under its title and file name", () => {
		const { plot, root } = mount(entry, { promos: false });
		const label = entry.label(plot);
		expect(drawnChart(root)?.textContent).toContain(label);
		fireEvent.click(downloadButton());
		expect(services.exportChartPng).toHaveBeenCalledOnce();
		const [[png]] = services.exportChartPng.mock.calls;
		const image = render(png.chart);
		expect(drawnChart(image.container)?.textContent).toContain(label);
		expect(services.exportChartPng).toHaveBeenCalledWith(
			expect.objectContaining({
				title: entry.title,
				fileName: entry.fileName,
			}),
		);
	});
});

it.each(SECTIONS)(
	"says on the page and in the PNG that the $chart figures count a promotion",
	(entry) => {
		mount(entry, { plans: [PROMOTED_PLAN_ID] });
		expect(screen.getByText(PROMO_NOTE)).toBeTruthy();
		fireEvent.click(downloadButton());
		const [[png]] = services.exportChartPng.mock.calls;
		expect(png.title).toBe(`${entry.title} (with usage promotions)`);
	},
);

describe("the cost-vs-score section's PNG", () => {
	const crowded = {
		labels: true,
		plans: plans.map((plan) => plan.id),
		families: COVERED_FAMILIES,
		hideReasoning: [],
	};

	it("includes the full crowded legend in the PNG height", () => {
		mount(SECTIONS[0], crowded);
		fireEvent.click(downloadButton());
		const [[png]] = services.exportChartPng.mock.calls;
		const image = render(png.chart);
		expect(
			image.container.querySelector("[data-model-legend] li:last-child button"),
		).toBeTruthy();
		expect(png.height).toBe("content");
	});

	it("labels models in the PNG when labels are hidden on the page", () => {
		const [value] = SECTIONS;
		const { plot, root } = mount(value, { labels: false });
		const label = value.label(plot);
		// The page names its models in the legend; the plot itself carries no tags.
		expect(plotTags(root)).not.toContain(label);
		fireEvent.click(downloadButton());
		const [[png]] = services.exportChartPng.mock.calls;
		const image = render(png.chart);
		expect(plotTags(image.container)).toContain(label);
		expect(
			image.container
				.querySelector('svg[role="group"]')
				?.getAttribute("height"),
		).toBe("620");
	});
});

/** The cost-vs-score section, remounted on searches, holding its pins. */
function pinnedSection() {
	const [value] = SECTIONS;
	let pins: LinkedPins = NO_LINKED_PINS;
	function onChange(next: LinkedPins) {
		pins = next;
	}
	function on(search: Partial<ViewSearch>) {
		const view = parseViewSearch(search);
		useLinkedPins.mockReturnValue({ ...pins, onChange });
		const plot = viewPlot(view, fixturePlans(view.promos));
		return value.section(plot, testFrame(plot, view));
	}
	return { on, pins: () => pins, emptyOn: value.emptyOn };
}

it("forgets pinned models and point details once its chart empties and draws again", () => {
	const section = pinnedSection();
	const selected = { plans: [plans[0].id] };
	const { rerender } = render(section.on(selected), { wrapper: WithServices });
	const name = pinWithDetails();

	expect(section.pins().pinned).toBeTruthy();
	rerender(section.on(section.emptyOn));
	expectPinsForgotten(section.pins());

	rerender(section.on(selected));
	expectNothingPinned(name);
	openPointDetails();
});

it("mentions no promotion when only regular points have times", () => {
	// Every model costs something and only GPT has times, whatever the live
	// data says. Claude alone is promoted.
	const board = leaderboards.intelligence;
	const live = board.models;
	onTestFinished(() => {
		Object.assign(board, { models: live });
	});
	Object.assign(board, {
		models: live.map((model) =>
			Struct.assign(model, {
				costPerTaskUsd: 1,
				secondsPerTask: model.lab === "anthropic" ? null : 60,
			}),
		),
	});
	const { plot } = mount(SECTIONS[1], {
		plans: ["claude-pro", "chatgpt-plus"],
		families: ["claude-opus-5-6", "gpt-6-1-terra"],
	});
	expect(plot.charts["cost-vs-score"]).toMatchObject({ promoted: true });
	expect(screen.queryByText(PROMO_NOTE)).toBeNull();
	fireEvent.click(downloadButton());
	expect(services.exportChartPng.mock.calls[0][0].title).toBe(
		SECTIONS[1].title,
	);
});
