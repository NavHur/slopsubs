import { cn } from "cn";
import type { NonEmptyReadonlyArray } from "effect/Array";
import { useMemo } from "react";
import type { ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { paretoFrontier } from "#/lib/chart";
import { familyColor } from "#/lib/families";
import type { Series } from "#/lib/series";
import type { RestingEmphasis } from "./chartFocus";
import { Axes, ParetoLine, SeriesLine } from "./ChartParts";
import { Crosshair, pointReadouts, shownCrosshairs } from "./Crosshair";
import {
	type AxisScale,
	type ChartLayout,
	chartLayout,
	costAxis,
	makeScales,
	valueTagHeight,
	xTicks,
} from "./geometry";
import {
	InteractivePlot,
	type PlotFrame,
	usePlotFrame,
} from "./InteractivePlot";
import { LabelledGroupSvg } from "./LabelledGroupSvg";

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

export function ValueChart({
	series,
	scale,
	showPareto,
	showLabels,
	benchmark,
}: {
	/** The lines to draw, styled as the page draws them. */
	series: NonEmptyReadonlyArray<Series>;
	scale: AxisScale;
	showPareto: boolean;
	showLabels: boolean;
	/** The benchmark the points score on. */
	benchmark: BenchmarkView;
}) {
	const frame = usePlotFrame(series, {
		labels: showLabels,
		tagHeight: valueTagHeight,
	});
	const { ref, size, modelNaming } = frame;
	const layout = chartLayout(size, modelNaming);

	return (
		<div
			ref={ref}
			// Only a tagged plot fills the section; a legend needs room below.
			className={cn(
				"relative",
				modelNaming === "tags" && "lg:min-h-0 lg:flex-1",
			)}
			data-chart-width={size.width}
		>
			<ValuePlot
				frame={frame}
				layout={layout}
				scale={scale}
				showPareto={showPareto}
				benchmark={benchmark}
			/>
		</div>
	);
}

/** The plot itself, once there is a line to draw. */
function ValuePlot({
	frame,
	layout,
	scale,
	showPareto,
	benchmark,
}: {
	frame: PlotFrame;
	layout: ChartLayout;
	scale: AxisScale;
	showPareto: boolean;
	benchmark: BenchmarkView;
}) {
	const { points, series } = frame;
	const frontier = useFrontier(points, showPareto);
	const { width } = frame.size;
	const { height } = layout;
	const { x, y, right } = makeScales(
		points,
		costAxis(points, scale),
		width,
		layout,
	);
	const place = (point: ValuePoint) => ({
		x: x(point.costPerTaskUsd),
		y: y(point.score),
	});

	return (
		<InteractivePlot
			frame={frame}
			resting={frontier}
			geometry={{ width, height, insets: layout.margin, place }}
			view={benchmark}
			svg={(content) => (
				<LabelledGroupSvg
					width={width}
					height={height}
					aria-label={`Effective cost per task versus ${benchmark.scoreLabel}`}
					className="block select-none"
				>
					{content}
				</LabelledGroupSvg>
			)}
		>
			{(focus) => {
				// Shown points are projected once; the guides and pills share them.
				const crosshairs = shownCrosshairs(
					focus.details,
					(point) => pointReadouts(point, { x, y }, layout, width, benchmark),
					{ width, height },
				);
				return (
					<>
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
						{showPareto && (
							<ParetoLine points={frontier.vertices} x={x} y={y} />
						)}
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
					</>
				);
			}}
		</InteractivePlot>
	);
}
