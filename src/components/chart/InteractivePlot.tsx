import { type ReactNode, useId } from "react";
import { linePoints, type ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { spreadLabels } from "#/lib/chart";
import type { ModelGroup } from "#/lib/series";
import {
	type ChartFocus,
	type RestingEmphasis,
	useChartFocus,
} from "./chartFocus";
import { ModelLegend, ModelTag } from "./ChartNames";
import { pointKey } from "./focusState";
import { LABEL_GAP } from "./geometry";
import { LabelledGroupSvg } from "./LabelledGroupSvg";
import { PlottedPoints } from "./nearestArea";
import type { PlotFrame } from "./plotFrame";
import { type AnchoredPoint, PointTooltip } from "./PointTooltip";
import { type Insets, insetRect, type Point } from "./rects";
import { useRovingFocus } from "./rovingFocus";
import { RovingHint } from "./RovingHint";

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

type InteractivePlotProps = {
	frame: PlotFrame;
	/** What stays lit while nothing is singled out. */
	resting?: RestingEmphasis;
	geometry: PlotGeometry;
	/** The benchmark the points score on. */
	view: BenchmarkView;
	/** Wraps the plot's content in the chart's SVG root, which names it. */
	renderSvg: (content: ReactNode) => ReactNode;
	/** The chart's own marks, drawn for the current focus. */
	children: (focus: ChartFocus) => ReactNode;
};

/**
 * A plot the visitor singles models and points out on. The chart hands over
 * its styled series, where it draws each point, its SVG root and its marks;
 * this adds the model tags or legend, and the details of the shown point,
 * weighed against the pinned one, docked beside them. The points, and the
 * tags or legend, are each a named group the keyboard enters once.
 */
export function InteractivePlot({
	frame: { element, measured, modelNaming, models, points },
	resting,
	geometry,
	view,
	renderSvg,
	children,
}: InteractivePlotProps) {
	const focus = useChartFocus(element, points, resting);
	const pointsHintId = useId();
	const modelsHintId = useId();
	return (
		<>
			{renderSvg(
				<>
					<PlotMarks
						placed={
							measured
								? points.map((point) => anchorOf(point, geometry.place).at)
								: null
						}
						hintId={pointsHintId}
					>
						{children(focus)}
					</PlotMarks>
					{modelNaming === "tags" && (
						<ModelTags
							models={models}
							geometry={geometry}
							focus={focus}
							hintId={modelsHintId}
						/>
					)}
				</>,
			)}
			<RovingHint id={pointsHintId} items="points" />
			<RovingHint id={modelsHintId} items="models" />
			<ShownPointDetails focus={focus} geometry={geometry} view={view} />
			{modelNaming === "legend" && (
				<ModelLegend models={models} focus={focus} hintId={modelsHintId} />
			)}
		</>
	);
}

/** The chart's marks. Only the areas round its points take presses, so a line
 * or marker drawn over a point never keeps one from it. */
function PlotMarks({
	placed,
	hintId,
	children,
}: {
	/** Where the points are, once the plot is measured. */
	placed: readonly Point[] | null;
	/** Tells how to move through the points. */
	hintId: string;
	children: ReactNode;
}) {
	return (
		<PlottedPoints value={placed}>
			<LabelledGroupSvg
				aria-label="Points"
				aria-describedby={hintId}
				className="pointer-events-none overflow-visible"
			>
				{children}
			</LabelledGroupSvg>
		</PlottedPoints>
	);
}

/** The shown point's card, docked in the plot. */
function ShownPointDetails({
	focus,
	geometry,
	view,
}: {
	focus: ChartFocus;
	geometry: PlotGeometry;
	view: BenchmarkView;
}) {
	const { details } = focus;
	if (!details) return null;
	const bounds = { width: geometry.width, height: geometry.height };
	function anchored(point: ValuePoint) {
		return anchorOf(point, geometry.place);
	}
	return (
		<PointTooltip
			shown={anchored(details.point)}
			selected={details.selected && anchored(details.selected)}
			plot={insetRect(bounds, geometry.insets)}
			bounds={bounds}
			pinned={details.pinned}
			onClose={focus.closeDetails}
			compare={{
				armed: focus.comparingNext,
				toggle: focus.toggleCompareNext,
			}}
			view={view}
		/>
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
	let [furthest] = placed;
	for (const at of placed) if (at.x > furthest.x) furthest = at;
	return furthest;
}

/**
 * Each model's tag right of the plot, spread so none overlap: one roving
 * group, top to bottom, that `hintId` tells how to move through.
 */
function ModelTags({
	models,
	geometry,
	focus,
	hintId,
}: {
	models: readonly ModelGroup[];
	geometry: PlotGeometry;
	focus: ChartFocus;
	hintId: string;
}) {
	const plot = insetRect(geometry, geometry.insets);
	const x = plot.left + plot.width + TAG_COLUMN_GAP_PX;
	const spread = spreadLabels({
		anchors: models.map((model) => {
			const end = tagAnchor(model, geometry.place);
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
