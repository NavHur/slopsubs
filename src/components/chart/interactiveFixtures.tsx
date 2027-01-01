import { fireEvent, screen } from "@testing-library/react";
import { vi } from "vite-plus/test";
import type { TimedPoint } from "#/domain/tradeoffs";
import type { ValuePoint } from "#/domain/value";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import type { Series } from "#/lib/series";
import { parseViewSearch } from "#/lib/view";
import { viewPlot } from "#/lib/viewPlotFixture";
import { type Angles, VIEW_PRESETS } from "./projection";
import { TradeoffChart } from "./TradeoffChart";
import { ValueChart } from "./ValueChart";
import { drawnThrough } from "./valueFixtures";

export { apiPoint } from "./valueFixtures";

export const view = BENCHMARK_VIEWS.intelligence;

export function valueChart(points: readonly ValuePoint[], labels = true) {
	return (
		<ValueChart
			series={drawnThrough(points)}
			scale="log"
			showPareto={false}
			showLabels={labels}
			benchmark={view}
		/>
	);
}

/** The page's default trade-off lines. */
export const tradeoffs = viewPlot(parseViewSearch({})).charts.tradeoffs;
if (tradeoffs.kind === "empty") throw new Error(tradeoffs.reason);
export const timedSeries = tradeoffs.drawn;

export function tradeoffChart(
	series: readonly [Series<TimedPoint>, ...Series<TimedPoint>[]],
	angles: Angles = VIEW_PRESETS.perspective,
) {
	return (
		<TradeoffChart
			series={series}
			angles={angles}
			onAnglesChange={vi.fn<() => void>()}
			view={view}
		/>
	);
}

export function escapeRegExp(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The model's tag or legend entry, whichever the chart offers. */
export function modelButton(name: string) {
	return screen.getByRole("button", {
		name: new RegExp(`^(Highlight )?${escapeRegExp(name)}$`),
	});
}

export function pointButton(p: ValuePoint) {
	return screen.getByRole("button", {
		name: new RegExp(
			`^${escapeRegExp(`${familyName(p.benchmark.family)} · API, ${p.benchmark.effortLabel},`)}`,
		),
	});
}

/** A trade-off option's button, named model first, then effort and pricing. */
export function optionButton(series: Series<TimedPoint>, p: TimedPoint) {
	return screen.getByRole("button", {
		name: new RegExp(
			`^${escapeRegExp(`${familyName(p.benchmark.family)}, ${p.benchmark.effortLabel}, ${series.pricing.label},`)}`,
		),
	});
}

/** The shown point's card. */
export function shownCard() {
	const card = screen
		.getByRole("table")
		.closest<HTMLElement>("[data-point-card]");
	if (!card) throw new Error("Missing details");
	return card;
}

/** Whether the shown point's card is placed over the plot. */
export function cardFloats() {
	return shownCard().style.left !== "";
}

export function detailsLeft() {
	const card = screen
		.getByRole("table")
		.closest<HTMLElement>("[style*='left:']");
	if (!card) throw new Error("Missing positioned details");
	return Number.parseFloat(card.style.left);
}

export function markerX(button: HTMLElement) {
	const circle = button.querySelector("circle");
	if (!circle) throw new Error("Missing point marker");
	return Number(circle.getAttribute("cx"));
}

/** Where the model tag's leader starts. */
export function leaderStart(name: string) {
	const leader = modelButton(name).querySelector("line");
	if (!leader) throw new Error("Missing tag leader");
	return Number(leader.getAttribute("x1"));
}

export function pinnable(names: readonly string[]) {
	return names.every((name) => {
		fireEvent.click(modelButton(name));
		return modelButton(name).getAttribute("aria-pressed") === "true";
	});
}

/** What a point scrolls to: older Firefox ignores a scroll to its group. */
export function ringOf(point: ValuePoint) {
	return pointButton(point).querySelector("circle");
}

/** Records what the page scrolls to from now on. */
export function watchScrolls() {
	const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
	const scrolls = vi.fn<(shown: Element) => void>();
	scroll.mockImplementation(function scrolled(this: Element) {
		scrolls(this);
	});
	return scrolls;
}
