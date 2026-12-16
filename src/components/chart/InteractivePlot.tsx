import type { NonEmptyReadonlyArray } from "effect/Array";
import { type ReactNode, useId, useMemo } from "react";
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
	modelNamingFor,
	type Insets,
	insetRect,
	LABEL_GAP,
	type Point,
	type Rect,
} from "./geometry";
import { LabelledGroupSvg } from "./LabelledGroupSvg";
import { type AnchoredPoint, PointTooltip } from "./PointTooltip";
import { useRovingFocus } from "./rovingFocus";
import { RovingHint } from "./RovingHint";
import { useChartRef } from "./useChartRef";

/** Labels allow wide charts to use tags. The value chart follows the toggle,
 * and the trade-off chart always allows them. */
export function usePlotFrame(
	series: NonEmptyReadonlyArray<Series>,
	{
		labels,
		tagHeight,
	}: { labels: boolean; tagHeight: (width: number) => number },
) {
	const { ref, element, size } = useChartRef();
	const points = useMemo(() => linePoints(series), [series]);
	const models = useMemo(() => groupByModel(series), [series]);
	const modelNaming = modelNamingFor(
		size.width,
		labels,
		models.length,
		tagHeight(size.width),
	);
	return { ref, element, size, modelNaming, models, points, series };
}

export type PlotFrame = ReturnType<typeof usePlotFrame>;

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
 * weighed against the pinned one, docked beside them. The points, and the
 * tags or legend, are each a named group the keyboard enters once.
 */
export function InteractivePlot({
	frame: { element, modelNaming, models, points },
	resting,
	geometry,
	view,
	svg,
	children,
}: {
	frame: PlotFrame;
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
	const focus = useChartFocus(element, points, resting);
	const pointsHintId = useId();
	const modelsHintId = useId();
	const { details } = focus;
	const bounds = { width: geometry.width, height: geometry.height };
	const plot = insetRect(bounds, geometry.insets);
	const anchored = (point: ValuePoint) => anchorOf(point, geometry.place);
	const tags = modelNaming === "tags" && (
		<ModelTags
			models={models}
			place={geometry.place}
			plot={plot}
			focus={focus}
			hintId={modelsHintId}
		/>
	);
	return (
		<>
			{svg(
				<>
					<LabelledGroupSvg
						aria-label="Points"
						aria-describedby={pointsHintId}
						className="overflow-visible"
					>
						{children(focus)}
					</LabelledGroupSvg>
					{tags}
				</>,
			)}
			<RovingHint id={pointsHintId} items="points" />
			<RovingHint id={modelsHintId} items="models" />
			{details && (
				<PointTooltip
					shown={anchored(details.point)}
					selected={details.selected && anchored(details.selected)}
					plot={plot}
					bounds={bounds}
					pinned={details.pinned}
					onClose={focus.closeDetails}
					compare={{
						armed: focus.comparingNext,
						toggle: focus.toggleCompareNext,
					}}
					view={view}
				/>
			)}
			{modelNaming === "legend" && (
				<ModelLegend models={models} focus={focus} hintId={modelsHintId} />
			)}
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
	const placed = linePoints(model.series).map(
		(point) => anchorOf(point, place).at,
	);
	return placed.reduce((a, b) => (b.x > a.x ? b : a));
}

/**
 * Each model's tag right of the plot, spread so none overlap: one roving
 * group, top to bottom, that `hintId` tells how to move through.
 */
function ModelTags({
	models,
	place,
	plot,
	focus,
	hintId,
}: {
	models: readonly ModelGroup[];
	place: PlotGeometry["place"];
	plot: Rect;
	focus: ChartFocus;
	hintId: string;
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
	const roving = useRovingFocus([spread.map(({ model }) => model.id)]);
	return (
		<LabelledGroupSvg
			aria-label="Models"
			aria-describedby={hintId}
			className="overflow-visible"
		>
			{spread.map(({ model, end, y }) => (
				<ModelTag
					key={model.id}
					model={model}
					from={[end.x, end.y]}
					at={[x, y]}
					focus={focus}
					roving={roving(model.id)}
				/>
			))}
		</LabelledGroupSvg>
	);
}
