import { fireEvent, screen } from "@testing-library/react";
import { vi } from "vite-plus/test";
import { leaderboards } from "#/data";
import type { TimedPoint } from "#/domain/tradeoffs";
import type { ValueLine, ValuePoint } from "#/domain/value";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import { pagePlot } from "#/lib/pagePlot";
import { buildSeries, type Series } from "#/lib/series";
import { parseViewSearch } from "#/lib/view";
import { type Angles, VIEW_PRESETS } from "./projection";
import { TradeoffChart } from "./TradeoffChart";
import { ValueChart } from "./ValueChart";

export const view = BENCHMARK_VIEWS.intelligence;

/** An API point of the nth family in the fixture, on that family's line. */
export function apiPoint(
	n: number,
	score: number,
	costPerTaskUsd: number,
	id = "",
) {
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
export function seriesThrough(points: readonly ValuePoint[]) {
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

export function valueChart(points: readonly ValuePoint[], labels = true) {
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
export const tradeoffs = pagePlot(parseViewSearch({})).charts.tradeoffs;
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
