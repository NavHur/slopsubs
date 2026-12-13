import type { NonEmptyReadonlyArray } from "effect/Array";
import { type ReactNode, type RefObject, useMemo } from "react";
import { linePoints, type ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { spreadLabels } from "#/lib/chart";
import { groupByModel, type ModelGroup, type Series } from "#/lib/series";
import {
	type ChartFocus,
	type RestingEmphasis,
	useChartFocus,
} from "./chartFocus";
import { ModelLegend, ModelTag } from "./ChartParts";
import { pointKey } from "./focusState";
import {
	COMPACT_WIDTH,
	type Insets,
	insetRect,
	LABEL_GAP,
	type Point,
	type Rect,
} from "./geometry";
import { type AnchoredPoint, PointTooltip } from "./PointTooltip";
import { useChartRef } from "./useChartRef";

/**
 * How a chart names its models, which is also how the visitor pins one:
 * tags in a column right of the plot, or a legend below it. A chart always
 * has one of the two.
 */
export type ModelKey = "tags" | "legend";

/** Tags need a wide chart with Labels on; every other chart gets the legend. */
function modelKeyFor(width: number, labels: boolean): ModelKey {
	return labels && width >= COMPACT_WIDTH ? "tags" : "legend";
}

/**
 * Measures the element `ref` lands on, and picks how the chart names its
 * models at that size; `labels` is the visitor's Labels setting.
 */
export function usePlotFrame({ labels }: { labels: boolean }) {
	const { ref, element, size } = useChartRef();
	return { ref, element, size, modelKey: modelKeyFor(size.width, labels) };
}

/** Where a chart draws. */
export type PlotGeometry = {
	width: number;
	height: number;
	/** Room between the chart's edges and its plot area, the tag column included. */
	insets: Insets;
	/** Where the chart draws a point of its series. */
	place: (point: ValuePoint) => Point | undefined;
};

/** Gap between the plot's right edge and the model tags (px). */
const TAG_COLUMN_GAP_PX = 24;

/**
 * A plot the visitor singles models and points out on. The chart hands over
 * its styled series, where it draws each point, its SVG root and its marks;
 * this adds the model tags or legend, and the details of the shown point,
 * weighed against the pinned one, docked beside them.
 */
export function InteractivePlot({
	element,
	modelKey,
	series,
	resting,
	geometry,
	view,
	svg,
	children,
}: {
	/** The measured chart, which Escape closes details and pins in. */
	element: RefObject<HTMLElement | null>;
	modelKey: ModelKey;
	series: NonEmptyReadonlyArray<Series>;
	/** What stays lit while nothing is singled out. */
	resting?: RestingEmphasis;
	geometry: PlotGeometry;
	/** The benchmark the points score on. */
	view: BenchmarkView;
	/** Wraps the plot's content in the chart's SVG root, which names it. */
	svg: (content: ReactNode) => ReactNode;
	/** The chart's own marks, drawn for the current focus. */
	children: (focus: ChartFocus) => ReactNode;
}) {
	const points = useMemo(() => linePoints(series), [series]);
	const models = useMemo(() => groupByModel(series), [series]);
	const focus = useChartFocus(element, points, resting);
	const { details } = focus;
	const bounds = { width: geometry.width, height: geometry.height };
	const plot = insetRect(bounds, geometry.insets);
	const anchored = (point: ValuePoint) => anchorOf(point, geometry.place);
	const tags = modelKey === "tags" && (
		<ModelTags
			models={models}
			place={geometry.place}
			plot={plot}
			focus={focus}
		/>
	);
	return (
		<>
			{svg(
				<>
					{children(focus)}
					{tags}
				</>,
			)}
			{details && (
				<PointTooltip
					shown={anchored(details.point)}
					selected={details.selected && anchored(details.selected)}
					plot={plot}
					bounds={bounds}
					pinned={details.pinned}
					onClose={focus.closeDetails}
					view={view}
				/>
			)}
			{modelKey === "legend" && <ModelLegend models={models} focus={focus} />}
		</>
	);
}

/**
 * The point where the chart draws it. Focus shows only points of the series,
 * and a chart places each one it draws, so a miss is a bug.
 */
function anchorOf(
	point: ValuePoint,
	place: PlotGeometry["place"],
): AnchoredPoint {
	const at = place(point);
	if (!at) throw new Error(`The chart does not place ${pointKey(point)}`);
	return { point, at };
}

/** Where a model's line ends for its tag: its point drawn furthest right. */
function tagAnchor(model: ModelGroup, place: PlotGeometry["place"]): Point {
	const placed = model.series
		.flatMap((s) => s.points)
		.map((point) => anchorOf(point, place).at);
	return placed.reduce((a, b) => (b.x > a.x ? b : a));
}

/** Each model's tag right of the plot, spread so none overlap. */
function ModelTags({
	models,
	place,
	plot,
	focus,
}: {
	models: readonly ModelGroup[];
	place: PlotGeometry["place"];
	plot: Rect;
	focus: ChartFocus;
}) {
	const x = plot.left + plot.width + TAG_COLUMN_GAP_PX;
	const spread = spreadLabels({
		anchors: models.map((model) => {
			const end = tagAnchor(model, place);
			return { id: model.id, anchorY: end.y, model, end };
		}),
		gap: LABEL_GAP,
		top: plot.top,
		bottom: plot.top + plot.height,
	});
	return spread.map(({ model, end, y }) => (
		<ModelTag
			key={model.id}
			model={model}
			from={[end.x, end.y]}
			at={[x, y]}
			focus={focus}
		/>
	));
}
