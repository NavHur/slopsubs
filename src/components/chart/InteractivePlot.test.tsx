// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { leaderboards } from "#/data";
import type { TimedPoint } from "#/domain/tradeoffs";
import type { ValueLine, ValuePoint } from "#/domain/value";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import { pagePlot } from "#/lib/pagePlot";
import { buildSeries, type Series } from "#/lib/series";
import { parseViewSearch } from "#/lib/view";
import { VIEW_PRESETS } from "./projection";
import { TradeoffChart } from "./TradeoffChart";
import { ValueChart } from "./ValueChart";

const size = vi.hoisted(() => ({ width: 960, height: 620 }));
vi.mock("./useChartRef", () => ({
	useChartRef: () => ({ ref: () => {}, element: { current: null }, size }),
}));

afterEach(cleanup);

const view = BENCHMARK_VIEWS.intelligence;

/** An API point of the nth family in the fixture, on that family's line. */
function apiPoint(n: number, score: number, costPerTaskUsd: number, id = "") {
	const { models } = leaderboards.intelligence;
	const family = [...new Set(models.map((m) => m.family))][n];
	const model = models.find((m) => m.family === family);
	if (!model) throw new Error(`fixture needs ${n + 1} families`);
	return {
		lineKey: `${family}@api`,
		score,
		costPerTaskUsd,
		benchmark: {
			...model,
			id: `${model.id}${id}`,
			effortLabel: `${model.effortLabel}${id}`,
			score,
			costPerTaskUsd,
		},
		pricing: { kind: "api" },
	} satisfies ValuePoint;
}

/** The lines through `points`, each point on the line its key names. */
function seriesThrough(points: readonly ValuePoint[]) {
	const lines = [...Map.groupBy(points, (p) => p.lineKey).values()].map(
		([first, ...rest]): ValueLine => ({
			key: first.lineKey,
			family: first.benchmark.family,
			pricing: first.pricing,
			points: [first, ...rest],
		}),
	);
	const [line, ...more] = buildSeries(lines);
	if (!line) throw new Error("no points to draw");
	return [line, ...more] as const;
}

function valueChart(points: readonly ValuePoint[], labels = true) {
	return (
		<ValueChart
			series={seriesThrough(points)}
			scale="log"
			showPareto={false}
			showLabels={labels}
			benchmark={view}
		/>
	);
}

/** The page's default trade-off lines. */
const tradeoffs = pagePlot(parseViewSearch({})).charts.tradeoffs;
if (tradeoffs.kind === "empty") throw new Error(tradeoffs.reason);
const timedSeries = tradeoffs.drawn;

function tradeoffChart(
	series: readonly [Series<TimedPoint>, ...Series<TimedPoint>[]],
) {
	return (
		<TradeoffChart
			series={series}
			angles={VIEW_PRESETS.perspective}
			onAnglesChange={() => {}}
			view={view}
		/>
	);
}

const escapeRegExp = (text: string) =>
	text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The model's tag or legend entry, whichever the chart offers. */
const modelButton = (name: string) =>
	screen.getByRole("button", {
		name: new RegExp(`^(Highlight )?${escapeRegExp(name)}$`),
	});

const pointButton = (p: ValuePoint) =>
	screen.getByRole("button", {
		name: new RegExp(
			`^${escapeRegExp(`${familyName(p.benchmark.family)} · API, ${p.benchmark.effortLabel},`)}`,
		),
	});

/** A trade-off option's button, named model first, then effort and pricing. */
const optionButton = (series: Series<TimedPoint>, p: TimedPoint) =>
	screen.getByRole("button", {
		name: new RegExp(
			`^${escapeRegExp(`${familyName(p.benchmark.family)}, ${p.benchmark.effortLabel}, ${series.pricing.label},`)}`,
		),
	});

/** The open details card, if any. */
const details = () => document.querySelector<HTMLElement>("div.absolute.z-10");

const pinnable = (names: readonly string[]) =>
	names.every((name) => {
		fireEvent.click(modelButton(name));
		return modelButton(name).getAttribute("aria-pressed") === "true";
	});

describe("InteractivePlot, naming models", () => {
	const points = [apiPoint(0, 40, 1), apiPoint(1, 30, 2)];
	const names = points.map((p) => familyName(p.benchmark.family));
	const timedNames = [...new Set(timedSeries.map((s) => s.modelId))].map(
		familyName,
	);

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

	it("ties each model's tag to its point drawn furthest right", () => {
		size.width = 960;
		const cheap = apiPoint(0, 40, 1);
		const pricier = apiPoint(0, 35, 3, "-pricier");
		render(valueChart([cheap, pricier]));
		const leader = modelButton(names[0]).querySelector("line");
		const circle = pointButton(pricier).querySelector("circle");
		// The point's marker sits on the half pixel; the leader starts 6px past it.
		expect(Number(leader?.getAttribute("x1"))).toBeCloseTo(
			Number(circle?.getAttribute("cx")) + 6,
			0,
		);
	});
});

describe("InteractivePlot, details", () => {
	const topLeft = apiPoint(0, 60, 0.5);
	const bottomRight = apiPoint(1, 20, 8);

	it("docks a hovered point's details away from it, and keeps them open once pinned", () => {
		size.width = 960;
		render(valueChart([topLeft, bottomRight]));
		fireEvent.mouseEnter(pointButton(topLeft));
		const awayFromTopLeft = Number.parseFloat(details()?.style.left ?? "");
		fireEvent.mouseLeave(pointButton(topLeft));
		fireEvent.mouseEnter(pointButton(bottomRight));
		const awayFromBottomRight = Number.parseFloat(details()?.style.left ?? "");
		expect(awayFromBottomRight).toBeLessThan(awayFromTopLeft);

		fireEvent.click(pointButton(bottomRight));
		fireEvent.mouseLeave(pointButton(bottomRight));
		expect(details()?.textContent).toContain(
			familyName(bottomRight.benchmark.family),
		);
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
		const card = details();
		expect(card?.style.visibility).not.toBe("hidden");
		expect(card?.textContent).toContain(familyName(pinned.benchmark.family));
		expect(card?.textContent).toContain(familyName(compared.benchmark.family));
	});

	it("closes the details of a hovered option whose line leaves the chart", () => {
		size.width = 960;
		const [first, ...rest] = timedSeries;
		const [kept, ...others] = rest;
		if (!kept) throw new Error("fixture needs two lines");
		const view = render(tradeoffChart(timedSeries));
		fireEvent.mouseEnter(optionButton(first, first.points[0]));
		expect(details()).not.toBeNull();
		view.rerender(tradeoffChart([kept, ...others]));
		expect(details()).toBeNull();
	});
});
