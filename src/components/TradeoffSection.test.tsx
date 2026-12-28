// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { VIEW_PRESETS } from "#/components/chart/projection";
import type { BenchmarkId } from "#/domain/enums";
import { type TimedPoint, tradeoffFrontier } from "#/domain/tradeoffs";
import { linePoints } from "#/domain/value";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { exportChartPng } from "#/lib/chart-export";
import { familyName } from "#/lib/families";
import { formatUsd } from "#/lib/format";
import type { PagePlot } from "#/lib/pagePlot";
import { parseViewSearch, type ViewSearch } from "#/lib/view";
import { viewPlot } from "#/lib/viewPlotFixture";
import type { PinLink } from "./chart/pinLink";
import { testFrame } from "./chartFrameFixture";
import { ChartServicesContext } from "./chartServices";
import { tradeoffPng } from "./tradeoffPng";
import { TradeoffSection } from "./TradeoffSection";

const services = {
	LinkedPins: ({ children }: { children: (link: PinLink) => ReactNode }) =>
		children({ pinned: null, held: null, onChange: vi.fn<() => void>() }),
	exportChartPng: vi.fn<typeof exportChartPng>(),
};

const camera = { linked: undefined, write: vi.fn<() => void>() };

/** What the page plots for a link's search, on its benchmark. */
function plotOf(search: Partial<ViewSearch>) {
	return viewPlot(parseViewSearch(search));
}

/** The timed lines the plot's trade-off chart draws. */
function timedLines({ charts: { tradeoffs } }: PagePlot) {
	if (tradeoffs.kind === "empty") throw new Error(tradeoffs.reason);
	return tradeoffs.drawn;
}

/** The plot's points that have a time per task, line by line. */
function timedOf({ charts }: PagePlot): TimedPoint[] {
	const cost = charts["cost-vs-score"];
	if (cost.kind === "empty") throw new Error(cost.reason);
	return linePoints(cost.drawn).flatMap((p) => {
		const secondsPerTask = p.benchmark.secondsPerTask;
		return secondsPerTask === null ? [] : [{ ...p, secondsPerTask }];
	});
}

/** The section as the page renders it on a benchmark. */
function markup(benchmark: BenchmarkId) {
	const view = parseViewSearch({ benchmark });
	const plot = viewPlot(view);
	return renderToStaticMarkup(
		<ChartServicesContext value={services}>
			<TradeoffSection
				camera={camera}
				plot={plot.charts.tradeoffs}
				frame={testFrame(plot, view)}
			/>
		</ChartServicesContext>,
	);
}

/** The chart's points; its model names are buttons too, "Highlight …". */
const POINTS = 'g[role="button"][aria-label]:not([aria-label^="Highlight "])';

/** The accessible names of the chart's point buttons, in markup order. */
function pointLabels(html: string): string[] {
	const document = new DOMParser().parseFromString(html, "text/html");
	return Array.from(
		document.querySelectorAll(POINTS),
		(point) => point.getAttribute("aria-label") ?? "",
	);
}

function pricingName({ pricing }: TimedPoint): string {
	return pricing.kind === "api" ? "API" : pricing.plan.label;
}

function sameEffort(a: TimedPoint, b: TimedPoint): boolean {
	return (
		a.benchmark.family === b.benchmark.family &&
		a.benchmark.effortLabel === b.benchmark.effortLabel
	);
}

/** How a point's accessible name starts: model, effort, pricing, cost. */
function labelPrefix(point: TimedPoint): string {
	const { family, effortLabel } = point.benchmark;
	return `${familyName(family)}, ${effortLabel}, ${pricingName(point)}, ${formatUsd(point.costPerTaskUsd)} per task`;
}

/** The label whose text starts as the point's accessible name does. */
function labelOf(labels: readonly string[], point: TimedPoint) {
	return labels.find((l) => l.startsWith(labelPrefix(point)));
}

/** Two points of one model and effort, priced under different pricings. */
function pricedTwoWays(timed: readonly TimedPoint[]): [TimedPoint, TimedPoint] {
	for (const a of timed) {
		const b = timed.find(
			(p) => sameEffort(a, p) && pricingName(a) !== pricingName(p),
		);
		if (b) return [a, b];
	}
	throw new Error("no effort priced two ways");
}

/** A point of the default page that another option beats. */
function beatenPoint(): TimedPoint {
	const timed = timedOf(plotOf({}));
	const worth = tradeoffFrontier(timed);
	const beaten = timed.find((p) => !worth.has(p));
	if (!beaten) throw new Error("no beaten point on the page");
	return beaten;
}

/** The PNG key's text lines when every timed point of the page is exported. */
function exportLegend() {
	const plot = plotOf({});
	const shown = timedLines(plot);
	const pricings = [...plot.pricings.values()];
	const { legend } = tradeoffPng(
		{ pricings, shown },
		VIEW_PRESETS.perspective,
		BENCHMARK_VIEWS.intelligence,
	);
	// The exporter reads the key as its text nodes.
	const lines = renderToString(legend)
		.split(/<[^>]*>/)
		.map((text) => text.trim())
		.filter(Boolean);
	return { all: linePoints(shown), pricings, lines };
}

function checkFill(point: Element, label: string, timed: TimedPoint[]) {
	const match = timed.find((p) => label.startsWith(labelPrefix(p)));
	if (!match) throw new Error(label);
	const { pricing } = match;
	const hollow =
		point.querySelector("path[stroke]")?.getAttribute("fill") === "var(--bg)";
	const half = Boolean(point.querySelector("path[clip-path]"));
	expect({ label, hollow, half }).toEqual({
		label,
		hollow: pricing.kind === "api",
		half: pricing.kind === "plan" && pricing.allowance.basis === "estimated",
	});
	if (hollow) return "hollow";
	return half ? "half" : "solid";
}

/** The default page's point buttons: how each is filled, and if it's beaten. */
function fillsAndBeaten(document: Document) {
	const timed = timedOf(plotOf({}));
	const fills = new Set<string>();
	const beaten = new Set<boolean>();
	for (const point of document.querySelectorAll(POINTS)) {
		const label = point.getAttribute("aria-label") ?? "";
		fills.add(checkFill(point, label, timed));
		beaten.add(label.includes("beaten"));
	}
	return { fills, beaten };
}

/** The PNG key names what survives, what fading means and every pricing. */
function expectExportLines(
	lines: string[],
	worthLine: string,
	pricings: ReturnType<typeof exportLegend>["pricings"],
) {
	expect(lines).toContain(worthLine);
	expect(lines.join(" ")).toMatch(/Faded/);
	const names = pricings.map((p) =>
		p.footing === "estimated" ? `${p.label} (estimated cap)` : p.label,
	);
	expect(lines).toEqual(expect.arrayContaining(names));
}

describe("TradeoffSection", () => {
	it("plots each timed option under every pricing, names each model and counts those worth weighing", () => {
		const timed = timedOf(plotOf({}));
		const html = markup("intelligence");
		const points = pointLabels(html);
		const labels = html.match(/aria-label="Highlight /g);
		const families = new Set(timed.map((p) => p.benchmark.family));
		expect(new Set(timed.map((p) => p.pricing.kind))).toEqual(
			new Set(["api", "plan"]),
		);
		expect(points).toHaveLength(timed.length);
		expect(labels).toHaveLength(families.size);
		const worth = tradeoffFrontier(timed).size;
		expect(html).toContain(
			`${worth} of ${timed.length} options worth weighing`,
		);
	});

	it("hands the PNG export a key of short one-line text nodes with the counts, meanings and every plotted pricing", () => {
		const { all, pricings, lines } = exportLegend();
		const worth = tradeoffFrontier(all).size;
		expect(pricings.length).toBeGreaterThan(1);
		expect(lines.length).toBeGreaterThan(1);
		expect(lines.filter((line) => line.length > 60)).toEqual([]);
		const worthLine = `${worth} of ${all.length} options worth weighing, at full strength`;
		expectExportLines(lines, worthLine, pricings);
	});
});

function expectBeatenLabel() {
	const label = labelOf(pointLabels(markup("intelligence")), beatenPoint());
	expect(label).toContain("beaten by another option");
	expect(label).not.toContain("beaten on cost, time and score");
}

it("says in a trade-off point's name how its plan's cap is known", () => {
	const onPlans = timedOf(plotOf({})).filter((p) => p.pricing.kind === "plan");
	const labels = pointLabels(markup("intelligence"));
	expect(labels.filter((label) => / cap\b/.test(label))).toHaveLength(
		onPlans.length,
	);
});

describe("TradeoffSection points", () => {
	it("names each point's pricing in its accessible name", () => {
		const timed = timedOf(plotOf({}));
		const labels = pointLabels(markup("intelligence"));
		expect(labels).toHaveLength(timed.length);
		expect(timed.filter((p) => labelOf(labels, p) === undefined)).toEqual([]);
		const [twin, other] = pricedTwoWays(timed);
		expect(labelOf(labels, twin)).not.toBe(labelOf(labels, other));
		expect(labelOf(labels, twin)).toContain(`, ${pricingName(twin)}, `);
		expect(labelOf(labels, other)).toContain(`, ${pricingName(other)}, `);
	});

	it("says a faded point has another option no worse on every measure and better on one", () => {
		expectBeatenLabel();
		const stale = /all three|cost, time and score by another/;
		const wording = "no worse on cost, time and score, and better on one";
		const html = markup("intelligence");
		expect(html).toContain(`Faded ones have another option ${wording}.`);
		expect(html).not.toMatch(stale);
		const { lines } = exportLegend();
		expect(lines).toContain("Faded: another is no worse on all, better on one");
		expect(lines.join(" ")).not.toMatch(stale);
	});

	it("draws all three pricing fills, worth weighing or beaten", () => {
		const document = new DOMParser().parseFromString(
			markup("intelligence"),
			"text/html",
		);
		const { fills, beaten } = fillsAndBeaten(document);
		expect(fills).toEqual(new Set(["hollow", "half", "solid"]));
		expect(beaten).toEqual(new Set([true, false]));
		const key = Array.from(document.querySelectorAll("li")).find((li) =>
			li.textContent.includes("Claude Ultra (estimated cap)"),
		);
		expect(key?.querySelector("path[clip-path]")).toBeTruthy();
	});

	it("explains an empty chart on a benchmark that never times its tasks", () => {
		const html = markup("frontiercode");
		expect(html).not.toContain('aria-roledescription="3D chart"');
		expect(html).toContain("No plotted model has a time per task");
	});
});
