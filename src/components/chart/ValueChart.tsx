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
	type CostScore,
	chartLayout,
	compactRightPx,
	makeScales,
	textWidth,
	TITLE_ROW_RISE_PX,
	TICK_LABEL_HEIGHT_PX,
	valueTagHeight,
	xTicks,
} from "./geometry";
import {
	InteractivePlot,
	type PlotFrame,
	usePlotFrame,
} from "./InteractivePlot";
import { LabelledGroupSvg } from "./LabelledGroupSvg";
import {
	type OnScale,
	SHORTEST_NOTE,
	offScaleNote,
	onScale,
	runsWithin,
} from "./onScale";

/**
 * The plotted points on the Pareto frontier (`lit`, which includes points
 * tied with a vertex) and their models, which stay lit while nothing is
 * singled out; both empty in NO_FRONTIER. No point past the cost axis's edge
 * beats a plotted one, so the plotted points' frontier is the whole
 * frontier's plotted part.
 */
type Frontier = RestingEmphasis;

const NO_FRONTIER: Frontier = {
	lit: new Set<ValuePoint>(),
	models: [],
};

const tieKey = (p: ValuePoint) => `${p.costPerTaskUsd}|${p.score}`;

function frontierOf(points: readonly ValuePoint[]): Frontier {
	const vertices = paretoFrontier(points);
	const vertexKeys = new Set(vertices.map(tieKey));
	const lit = points.filter((p) => vertexKeys.has(tieKey(p)));
	return {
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
	const view = useMemo(() => onScale(series, scale), [series, scale]);
	const frame = usePlotFrame(view.series, {
		labels: showLabels,
		tagHeight: valueTagHeight,
	});
	const { ref, size, modelNaming } = frame;
	const base = chartLayout(size, modelNaming, compactRightPx[scale]);
	const { margin } = base;
	const noteY = margin.top - TITLE_ROW_RISE_PX;
	const note = offScaleNote(
		size.width - margin.left - margin.right - textWidth(benchmark.axisLabel),
	);
	// Without room for the note, the score title takes a row of its own.
	const extraTop = view.offScale && !note ? TICK_LABEL_HEIGHT_PX : 0;
	const layout = { ...base, margin: { ...margin, top: margin.top + extraTop } };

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
				note={{ text: note ?? SHORTEST_NOTE, y: noteY }}
				layout={layout}
				view={view}
				showPareto={showPareto}
				benchmark={benchmark}
			/>
		</div>
	);
}

/** The plot itself, once there is a line to draw. */
function ValuePlot({
	note,
	frame,
	layout,
	view,
	showPareto,
	benchmark,
}: {
	note: { text: string; y: number };
	frame: PlotFrame;
	layout: ChartLayout;
	view: OnScale;
	showPareto: boolean;
	benchmark: BenchmarkView;
}) {
	const { points, series } = frame;
	const frontier = useFrontier(points, showPareto);
	const frontierLine = useFrontierLine(view, showPareto);
	const { width } = frame.size;
	const { height } = layout;
	const { scale } = view.cost;
	const { x, y, right } = makeScales(view.points, view.cost, width, layout);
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
						{showPareto && <ParetoLine points={frontierLine} x={x} y={y} />}
						{view.offScale && (
							<text
								x={right}
								y={note.y}
								textAnchor="end"
								className="fill-subtle text-[12px]"
							>
								{note.text}
							</text>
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
								line={view.cutLines.get(s.id)}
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

/**
 * The frontier over every point, plotted or not, up to the cost axis's edge:
 * where it runs on past the edge, it ends there.
 */
function useFrontierLine(view: OnScale, showPareto: boolean) {
	return useMemo(
		(): readonly CostScore[] =>
			showPareto
				? (runsWithin(paretoFrontier(view.points), view.cost.domain[1])[0] ??
					[])
				: [],
		[view, showPareto],
	);
}
