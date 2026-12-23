// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as Effect from "effect/Effect";
import type { ReactElement } from "react";
import {
	afterEach,
	describe,
	expect,
	expectTypeOf,
	it,
	onTestFinished,
	vi,
} from "vite-plus/test";
import { leaderboards, plans } from "#/data";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { exportChartPng } from "#/lib/chart-export";
import { familyName } from "#/lib/families";
import { type ChartPlot, type PagePlot, pagePlot } from "#/lib/pagePlot";
import {
	type ChartView,
	COVERED_FAMILIES,
	type LinkedPins,
	NO_LINKED_PINS,
	type PinnableChart,
	parseViewSearch,
	SECTION_NAMES,
	type ViewSearch,
} from "#/lib/view";
import { useLinkedPins } from "#/lib/viewRoute";
import type { ChartSection } from "./ChartSection";
import { fixturePlans } from "./promoFixture";
import { RankedSection } from "./RankedSection";
import { TasksSection } from "./TasksSection";
import { TradeoffSection } from "./TradeoffSection";
import { ValueSection } from "./ValueSection";

vi.mock("#/lib/chart-export", async (importOriginal) => ({
	...(await importOriginal<typeof import("#/lib/chart-export")>()),
	exportChartPng: vi.fn(() => Effect.void),
}));

vi.mock("#/lib/viewRoute", () => ({
	useLinkedPins: vi.fn(() => ({ ...NO_LINKED_PINS, onChange: ignoreChange })),
}));
afterEach(() => {
	vi.mocked(useLinkedPins).mockReset();
	cleanup();
	vi.clearAllMocks();
});

const { tabLabel } = BENCHMARK_VIEWS.intelligence;
const ignoreChange = () => {};
const PROMO_NOTE = "Includes promo pricing";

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
	section: (plot: PagePlot, view: ChartView) => ReactElement;
	/** A link on which the chart draws nothing. */
	emptyOn: Partial<ViewSearch>;
	title: string;
	fileName: string;
}[] = [
	{
		chart: "cost-vs-score",
		label: ({ charts }) => familyName(first(charts["cost-vs-score"]).modelId),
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
		label: ({ charts }) => familyName(first(charts.tradeoffs).modelId),
		section: ({ charts, pricings }, view) => (
			<TradeoffSection
				plot={charts.tradeoffs}
				pricings={[...pricings.values()]}
				benchmark={BENCHMARK_VIEWS[view.benchmark]}
			/>
		),
		emptyOn: { benchmark: "frontiercode" },
		title: `Cost, time and ${tabLabel} score`,
		fileName: "slopsubs-tradeoffs-intelligence.png",
	},
	{
		chart: "tasks-per-week",
		label: ({ charts }) => first(charts["tasks-per-week"]).plan.label,
		section: ({ charts }, view) => (
			<TasksSection plot={charts["tasks-per-week"]} view={view} />
		),
		emptyOn: { plans: [] },
		title: `${tabLabel} tasks per week on each plan`,
		fileName: "slopsubs-tasks-per-week-intelligence.png",
	},
	{
		chart: "ranked-cost",
		label: ({ charts }) => familyName(first(charts["ranked-cost"]).family),
		section: ({ charts }, view) => (
			<RankedSection plot={charts["ranked-cost"]} view={view} />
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
	const plot = pagePlot(view, fixturePlans(view.promos));
	const { container } = render(section(plot, view));
	const root = container.querySelector("section");
	if (!root) throw new Error("no section rendered");
	return { plot, root };
}

const downloadButton = () =>
	screen.getByRole<HTMLButtonElement>("button", { name: "Download PNG" });

/** A drawn chart marks its root with its laid-out width, for the PNG. */
const drawnChart = (root: Element) => root.querySelector("[data-chart-width]");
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

	it("is headed by the name its nav link carries", () => {
		mount(entry, {});
		expect(
			screen.getByRole("heading", { name: SECTION_NAMES[entry.chart] }),
		).toBeTruthy();
	});

	it("draws what its entry holds and exports it under its title and file name", () => {
		const { plot, root } = mount(entry, { promos: false });
		const label = entry.label(plot);
		expect(drawnChart(root)?.textContent).toContain(label);
		fireEvent.click(downloadButton());
		expect(exportChartPng).toHaveBeenCalledOnce();
		const [[png]] = vi.mocked(exportChartPng).mock.calls;
		const image = render(<>{png.chart}</>);
		expect(drawnChart(image.container)?.textContent).toContain(label);
		expect(exportChartPng).toHaveBeenCalledWith(
			expect.objectContaining({
				title: entry.title,
				fileName: entry.fileName,
			}),
		);
	});

	it("says on the page and in the PNG's title that its figures count a promotion", () => {
		mount(entry, { plans: ["claude-max-20x"] });
		expect(screen.getByText(PROMO_NOTE)).toBeTruthy();
		fireEvent.click(downloadButton());
		const [[png]] = vi.mocked(exportChartPng).mock.calls;
		expect(png.title).toBe(`${entry.title} (promo pricing)`);
	});
});

describe("the cost-vs-score section", () => {
	it.each([false, true])(
		"keeps the empty desktop section at least 540px high with Labels %s",
		(labels) => {
			const [value] = SECTIONS;
			const { root } = mount(value, { ...value.emptyOn, labels });
			expect(drawnChart(root)).toBeNull();
			expect(root.classList.contains("lg:min-h-[540px]")).toBe(true);
		},
	);

	const crowded = {
		labels: true,
		plans: plans.map((plan) => plan.id),
		families: COVERED_FAMILIES,
		hideReasoning: [],
	};

	it("includes the full crowded legend in the PNG height", () => {
		mount(SECTIONS[0], crowded);
		fireEvent.click(downloadButton());
		const [[png]] = vi.mocked(exportChartPng).mock.calls;
		const image = render(<>{png.chart}</>);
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
		const [[png]] = vi.mocked(exportChartPng).mock.calls;
		const image = render(<>{png.chart}</>);
		expect(plotTags(image.container)).toContain(label);
		expect(
			image.container
				.querySelector('svg[role="group"]')
				?.getAttribute("height"),
		).toBe("620");
	});

	it("forgets pinned models and point details once its chart empties and draws again", () => {
		const [value] = SECTIONS;
		let pins: LinkedPins = NO_LINKED_PINS;
		const onChange = (next: LinkedPins) => {
			pins = next;
		};
		const sectionOn = (search: Partial<ViewSearch>) => {
			const view = parseViewSearch(search);
			vi.mocked(useLinkedPins).mockReturnValue({ ...pins, onChange });
			return value.section(pagePlot(view, fixturePlans(view.promos)), view);
		};
		const selected = { plans: [plans[0].id] };
		const { rerender } = render(sectionOn(selected));
		const [tag] = screen.getAllByRole("button", { name: /^Highlight / });
		const name = tag.getAttribute("aria-label") ?? "";
		fireEvent.click(tag);
		expect(tag.getAttribute("aria-pressed")).toBe("true");

		const point = () =>
			screen.getAllByRole("button", { name: /effective cost per task/ })[0];
		const details = { name: "Close details" };
		fireEvent.click(point());
		expect(screen.getByRole("button", details)).toBeTruthy();

		expect(pins.pinned).toBeTruthy();
		rerender(sectionOn(value.emptyOn));
		expect(pins).toEqual(NO_LINKED_PINS);
		expect(screen.queryAllByRole("button", { name: /^Highlight / })).toEqual(
			[],
		);

		rerender(sectionOn(selected));
		const redrawn = screen.getByRole("button", { name });
		expect(redrawn.getAttribute("aria-pressed")).toBe("false");
		expect(screen.queryByRole("button", details)).toBeNull();
		fireEvent.click(point());
		expect(screen.getByRole("button", details)).toBeTruthy();
	});
});

it("omits promo pricing when only regular points have times", () => {
	// Time only GPT, whatever the live data times; Claude alone is promoted.
	const board = leaderboards.intelligence;
	const live = board.models;
	onTestFinished(() => {
		Object.assign(board, { models: live });
	});
	Object.assign(board, {
		models: live.map((model) => ({
			...model,
			secondsPerTask: model.lab === "anthropic" ? null : 60,
		})),
	});
	const { plot } = mount(SECTIONS[1], {
		plans: ["claude-pro", "chatgpt-plus"],
		families: ["claude-opus-5-6", "gpt-6-1-terra"],
	});
	expect(plot.charts["cost-vs-score"]).toMatchObject({ promoted: true });
	expect(screen.queryByText(PROMO_NOTE)).toBeNull();
	fireEvent.click(downloadButton());
	expect(vi.mocked(exportChartPng).mock.calls[0][0].title).toBe(
		SECTIONS[1].title,
	);
});
