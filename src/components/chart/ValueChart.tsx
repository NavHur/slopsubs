import type { ScaleLinear } from "d3-scale";
import type { NonEmptyReadonlyArray } from "effect/Array";
import { useMemo } from "react";
import { linePoints, type ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { paretoFrontier, spreadLabels } from "#/lib/chart";
import { familyColor } from "#/lib/families";
import type { ChartPlot } from "#/lib/pagePlot";
import {
	groupByModel,
	type ModelGroup,
	modelEnd,
	type Series,
} from "#/lib/series";
import { useChartFocus } from "./chartFocus";
import type { RestingEmphasis } from "./chartFocus";
import {
	Axes,
	ModelLegend,
	ModelTags,
	ParetoLine,
	SeriesLine,
} from "./ChartParts";
import { Crosshair, pointReadouts, shownCrosshairs } from "./Crosshair";
import {
	type AxisScale,
	type ChartLayout,
	chartLayout,
	LABEL_GAP,
	makeScales,
	px,
	xTicks,
} from "./geometry";
import { PointTooltip } from "./PointTooltip";
import { useChartRef } from "./useChartRef";

/**
 * The Pareto frontier's `vertices`, the plotted points on it (`lit`, which
 * includes points tied with a vertex), and their models, which stay lit while
 * nothing is singled out; all empty in NO_FRONTIER.
 */
type Frontier = RestingEmphasis & { vertices: readonly ValuePoint[] };

const NO_FRONTIER: Frontier = {
	vertices: [],
	lit: new Set<ValuePoint>(),
	models: [],
};

const tieKey = (p: ValuePoint) => `${p.costPerTaskUsd}|${p.score}`;

function frontierOf(points: readonly ValuePoint[]): Frontier {
	const vertices = paretoFrontier(points);
	const vertexKeys = new Set(vertices.map(tieKey));
	const lit = points.filter((p) => vertexKeys.has(tieKey(p)));
	return {
		vertices,
		lit: new Set(lit),
		models: [...new Set(lit.map((p) => p.benchmark.family))],
	};
}

function useFrontier(points: readonly ValuePoint[], showPareto: boolean) {
	return useMemo(
		() => (showPareto ? frontierOf(points) : NO_FRONTIER),
		[points, showPareto],
	);
}

/** Where each model's name sits beside the plot, spread so none overlap. */
function endLabels(
	models: readonly ModelGroup[],
	y: ScaleLinear<number, number>,
	{ endLabels: shown, height, margin }: ChartLayout,
) {
	if (!shown) return [];
	return spreadLabels({
		anchors: models.map((m) => ({
			id: m.id,
			anchorY: px(y(modelEnd(m).score)),
		})),
		gap: LABEL_GAP,
		top: margin.top,
		bottom: height - margin.bottom,
	});
}

export function ValueChart({
	plot,
	scale,
	showPareto,
	showLabels,
	benchmark,
}: {
	/** The lines to draw, styled as the page draws them, or why there are
	 * none; see pagePlot. */
	plot: ChartPlot<Series>;
	scale: AxisScale;
	showPareto: boolean;
	showLabels: boolean;
	/** The benchmark the points score on. */
	benchmark: BenchmarkView;
}) {
	const { ref, element, size } = useChartRef();
	const layout = chartLayout(size, { labels: showLabels });

	if (plot.kind === "empty") {
		return (
			<div
				ref={ref}
				className="grid place-items-center text-sm text-muted lg:min-h-0 lg:flex-1"
				style={{ height: layout.height }}
			>
				{plot.reason}
			</div>
		);
	}
	return (
		<ValuePlot
			series={plot.drawn}
			chartRef={ref}
			element={element}
			size={size}
			layout={layout}
			scale={scale}
			showPareto={showPareto}
			benchmark={benchmark}
		/>
	);
}

type ChartRef = ReturnType<typeof useChartRef>;

/** The plot itself, once there is a line to draw. */
function ValuePlot({
	series,
	chartRef: ref,
	element,
	size,
	layout,
	scale,
	showPareto,
	benchmark,
}: {
	series: NonEmptyReadonlyArray<Series>;
	/** ValueChart's measuring ref, its element and size: see useChartRef. */
	chartRef: ChartRef["ref"];
	element: ChartRef["element"];
	size: ChartRef["size"];
	layout: ChartLayout;
	scale: AxisScale;
	showPareto: boolean;
	benchmark: BenchmarkView;
}) {
	const { width } = size;
	const points = useMemo(() => linePoints(series), [series]);
	const models = useMemo(() => groupByModel(series), [series]);
	const frontier = useFrontier(points, showPareto);
	const focus = useChartFocus(element, points, frontier);
	const { details } = focus;
	const { height } = layout;

	const { x, y, right } = makeScales(points, scale, width, layout);
	const labels = endLabels(models, y, layout);
	// Shown points are projected once; the guides, pills and tooltip share them.
	const crosshairs = shownCrosshairs(
		details,
		(point) => pointReadouts(point, { x, y }, layout, width, benchmark),
		{ width, height },
	);
	const tooltipAnchor = crosshairs.at(-1)?.readouts.at;

	return (
		<div
			ref={ref}
			data-chart-width={width}
			className="relative lg:min-h-0 lg:flex-1"
		>
			<svg
				width={width}
				height={height}
				// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an SVG root cannot be a fieldset; role=img would hide the buttons inside
				role="group"
				aria-label={`Effective cost per task versus ${benchmark.scoreLabel}`}
				className="block select-none"
			>
				<Axes
					x={x}
					y={y}
					right={right}
					ticks={xTicks(x, scale)}
					scale={scale}
					layout={layout}
					readouts={crosshairs.map((c) => c.readouts)}
					axisLabel={benchmark.axisLabel}
				/>
				{showPareto && <ParetoLine points={frontier.vertices} x={x} y={y} />}
				{crosshairs.map((c) => (
					<Crosshair
						key={c.solid ? "selected" : "shown"}
						readouts={c.readouts}
						layout={layout}
						color={familyColor(c.point.benchmark.family)}
						solid={c.solid}
					/>
				))}
				{series.map((s) => (
					<SeriesLine
						key={s.id}
						series={s}
						x={x}
						y={y}
						focus={focus}
						benchmark={benchmark}
					/>
				))}
				<ModelTags
					labels={labels}
					models={models}
					x={x}
					right={right}
					focus={focus}
				/>
			</svg>
			{details && tooltipAnchor && (
				<PointTooltip
					point={details.point}
					selected={details.selected}
					anchor={tooltipAnchor}
					bounds={{ width, height }}
					pinned={details.pinned}
					onClose={focus.closeDetails}
					view={benchmark}
				/>
			)}
			{layout.compact && <ModelLegend models={models} focus={focus} />}
		</div>
	);
}
