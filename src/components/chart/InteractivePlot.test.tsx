// @vitest-environment happy-dom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import { plans } from "#/data";
import type { TimedPoint } from "#/domain/tradeoffs";
import { linePoints, type ValuePoint } from "#/domain/value";
import { COVERED_FAMILIES, familyName } from "#/lib/families";
import { pagePlot } from "#/lib/pagePlot";
import type { Series } from "#/lib/series";
import { parseViewSearch } from "#/lib/view";
import {
	apiPoint,
	valueChart,
	timedSeries,
	tradeoffChart,
	pointButton,
	optionButton,
	cardFloats,
	detailsLeft,
	markerX,
	leaderStart,
	pinnable,
} from "./interactiveFixtures";
import { pressArea, takeEachOthersRoom } from "./pressAreaFixtures";
import { VIEW_PRESETS } from "./projection";
import { stubChartSize } from "./stubChartSize";

const size = { width: 960, height: 620 };
beforeEach(() => stubChartSize(size));
afterEach(cleanup);

function timedModelNames() {
	return [...new Set(timedSeries.map((s) => s.modelId))].map(familyName);
}

/** One model's two lines, at different prices. */
function twoPricesOfOneModel() {
	const first = timedSeries[0];
	const second = timedSeries.find(
		(s) => s.modelId === first.modelId && s.id !== first.id,
	);
	if (!second) throw new Error("fixture needs two prices for one model");
	return [first, second] as const;
}

function markerXs(lines: readonly Series<TimedPoint>[]) {
	return lines.flatMap((s) => s.points.map((p) => markerX(optionButton(s, p))));
}

/** Where the details dock while `p` is hovered. */
function hoveredDetailsLeft(p: ValuePoint) {
	fireEvent.mouseEnter(pointButton(p));
	const left = detailsLeft();
	fireEvent.mouseLeave(pointButton(p));
	return left;
}

/** Both charts with every plan, model and reasoning effort plotted. */
function everyModelCharts() {
	const { charts } = pagePlot(
		parseViewSearch({
			plans: plans.map((p) => p.id),
			families: COVERED_FAMILIES,
			hideReasoning: [],
		}),
	);
	const value = charts["cost-vs-score"];
	const timed = charts.tradeoffs;
	if (value.kind === "empty" || timed.kind === "empty")
		throw new Error("fixture needs both charts");
	return { value, timed };
}

it.each([
	["cost-vs-score", 390, "phone"],
	["tradeoffs", 390, "phone"],
	["cost-vs-score", 960, "crowded desktop"],
] as const)(
	"names every model in the %s legend at %i pixels (%s)",
	(chart, width, _layout) => {
		size.width = width;
		const { value, timed } = everyModelCharts();
		const series = chart === "tradeoffs" ? timed.drawn : value.drawn;
		const expected = [...new Set(series.map((s) => familyName(s.modelId)))];
		render(
			chart === "tradeoffs"
				? tradeoffChart(timed.drawn)
				: valueChart(linePoints(value.drawn)),
		);
		const buttons = within(screen.getByRole("list")).getAllByRole("button");
		expect(buttons.map((button) => button.textContent)).toEqual(expected);
	},
);

describe("InteractivePlot, naming models", () => {
	const points = [apiPoint(0, 40, 1), apiPoint(1, 30, 2)];
	const names = points.map((p) => familyName(p.benchmark.family));
	const timedNames = timedModelNames();

	it.each([
		[390, true],
		[390, false],
		[960, true],
		[960, false],
	])(
		"lets the visitor pin each model at width %s with Labels %s",
		(width, labels) => {
			size.width = width;
			render(valueChart(points, labels));
			expect(pinnable(names)).toBe(true);
		},
	);

	it.each([390, 960])(
		"lets the visitor pin each model on the trade-off chart at width %s",
		(width) => {
			size.width = width;
			render(tradeoffChart(timedSeries));
			expect(pinnable(timedNames)).toBe(true);
		},
	);
});

/** How far past its unrounded point a tag's leader starts. */
const LEADER_GAP_PX = 9;

describe("InteractivePlot, naming models", () => {
	const timedNames = timedModelNames();
	const names = [familyName(apiPoint(0, 40, 1).benchmark.family)];

	it("ties a tag to the rightmost effort even when it comes first", () => {
		size.width = 960;
		const cheap = apiPoint(0, 40, 1);
		const pricier = apiPoint(0, 35, 3, "-pricier");
		render(valueChart([pricier, cheap]));
		// Value markers round to tenths.
		expect(leaderStart(names[0])).toBeCloseTo(
			markerX(pointButton(pricier)) + LEADER_GAP_PX,
			1,
		);
	});

	it("tracks the rightmost projected point across pricing lines as the camera turns", () => {
		size.width = 960;
		const lines = twoPricesOfOneModel();
		const { rerender } = render(
			tradeoffChart(lines, VIEW_PRESETS["cost-score"]),
		);
		const before = markerXs(lines);
		expect(leaderStart(timedNames[0])).toBeCloseTo(
			Math.max(...before) + LEADER_GAP_PX,
			1,
		);
		rerender(tradeoffChart(lines, { yaw: 90, pitch: 0 }));
		const after = markerXs(lines);
		expect(after.indexOf(Math.max(...after))).not.toBe(
			before.indexOf(Math.max(...before)),
		);
		expect(leaderStart(timedNames[0])).toBeCloseTo(
			Math.max(...after) + LEADER_GAP_PX,
			1,
		);
	});
});

/** The scrolls to a card since the test began. */
function watchScrolls() {
	const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
	const scrolls = vi.fn<(top: Element) => void>();
	scroll.mockImplementation(function scrolled(this: Element) {
		scrolls(this);
	});
	return scrolls;
}

describe("InteractivePlot, pressing crowded points", () => {
	it("gives a press to the nearest of them", () => {
		render(tradeoffChart(timedSeries));
		const targets = screen
			.getAllByRole("button", { name: /per task/ })
			.map(pressArea);
		expect(targets.length).toBeGreaterThan(20);
		expect(targets.some(({ corners }) => corners.length !== 4)).toBe(true);
		expect(takeEachOthersRoom(targets)).toBe(false);
	});
});

describe("InteractivePlot, details on a phone", () => {
	const [hovered, pressed] = [apiPoint(0, 60, 0.5), apiPoint(1, 20, 8)];
	afterEach(() => vi.restoreAllMocks());

	it("float over the plot until a point is pinned, then sit under it", () => {
		size.width = 390;
		render(valueChart([hovered, pressed]));
		fireEvent.mouseEnter(pointButton(hovered));
		expect(cardFloats()).toBe(true);
		fireEvent.click(pointButton(pressed));
		expect(cardFloats()).toBe(false);
	});

	it("come into view after a press", async () => {
		size.width = 390;
		const scrolls = watchScrolls();
		render(valueChart([hovered, pressed]));
		fireEvent.click(pointButton(pressed));
		await vi.waitFor(() => expect(scrolls).toHaveBeenCalledOnce());
		expect(scrolls.mock.lastCall?.[0].contains(screen.getByRole("table"))).toBe(
			true,
		);
	});
});

describe("InteractivePlot, details", () => {
	const topLeft = apiPoint(0, 60, 0.5);
	const bottomRight = apiPoint(1, 20, 8);

	it("docks a hovered point's details away from it, and keeps them open once pinned", () => {
		size.width = 960;
		render(valueChart([topLeft, bottomRight]));
		const awayFromTopLeft = hoveredDetailsLeft(topLeft);
		const awayFromBottomRight = hoveredDetailsLeft(bottomRight);
		expect(awayFromBottomRight).toBeLessThan(awayFromTopLeft);

		fireEvent.click(pointButton(bottomRight));
		fireEvent.mouseLeave(pointButton(bottomRight));
		expect(screen.getByRole("table")).toBeTruthy();
		expect(screen.getByRole("button", { name: "Close details" })).toBeTruthy();
	});

	it("places a point compared with the pinned one on the trade-off chart", () => {
		size.width = 960;
		render(tradeoffChart(timedSeries));
		const [first, second] = timedSeries;
		const pinned = first.points[0];
		const compared = second.points[0];
		fireEvent.click(optionButton(first, pinned));
		fireEvent.mouseEnter(optionButton(second, compared));
		expect(
			screen.getByRole("columnheader", { name: /^Selected/ }).textContent,
		).toContain(familyName(pinned.benchmark.family));
		expect(
			screen.getByRole("columnheader", { name: /^Compared/ }).textContent,
		).toContain(familyName(compared.benchmark.family));
	});

	it("closes the details of a hovered option whose line leaves the chart", () => {
		size.width = 960;
		const [first, ...rest] = timedSeries;
		const [kept, ...others] = rest;
		if (!kept) throw new Error("fixture needs two lines");
		const rendered = render(tradeoffChart(timedSeries));
		fireEvent.mouseEnter(optionButton(first, first.points[0]));
		expect(screen.queryByRole("table")).not.toBeNull();
		rendered.rerender(tradeoffChart([kept, ...others]));
		expect(screen.queryByRole("table")).toBeNull();
	});
});

it.each([
	[390, "grid-cols-2"],
	[960, "grid-cols-3"],
])("lays a %i pixel chart's model list in %s", (width, columns) => {
	size.width = width;
	const { value } = everyModelCharts();
	render(valueChart(linePoints(value.drawn)));
	expect(screen.getByRole("list").classList).toContain(columns);
});
