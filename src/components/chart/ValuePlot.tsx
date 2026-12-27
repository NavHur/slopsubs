import type { ScaleLinear } from "d3-scale";
import { use } from "react";
import type { ReactNode } from "react";
import type { ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { Axes } from "./Axes";
import { xTicks } from "./axisLabels";
import { ModelColorContext } from "./chartColors";
import type { ChartFocus } from "./chartFocus";
import { ParetoLine, SeriesLine } from "./ChartParts";
import { Crosshair } from "./Crosshair";
import {
	pointReadouts,
	type ShownCrosshair,
	shownCrosshairs,
} from "./crosshairs";
import { useFrontier, useFrontierLine } from "./frontier";
import { type ChartLayout, makeScales, type XScale } from "./geometry";
import { InteractivePlot, type PlotGeometry } from "./InteractivePlot";
import { LabelledGroupSvg } from "./LabelledGroupSvg";
import type { OnScale } from "./onScale";
import type { PlotFrame } from "./plotFrame";

/** The note that API lines run off the scale, and its baseline. */
export type ScaleNote = { text: string; y: number };

type PlotScales = {
	x: XScale;
	y: ScaleLinear<number, number>;
	right: number;
};

/** The plot itself, once there is a line to draw. */
export function ValuePlot({
	note,
	frame,
	layout,
	view,
	showPareto,
	benchmark,
}: {
	note: ScaleNote;
	frame: PlotFrame;
	layout: ChartLayout;
	view: OnScale;
	showPareto: boolean;
	benchmark: BenchmarkView;
}) {
	const frontier = useFrontier(frame.points, showPareto);
	const frontierLine = useFrontierLine(view, showPareto);
	const scales = makeScales(view.points, view.cost, frame.size.width, layout);
	const geometry = plotGeometry(frame.size.width, layout, scales);
	return (
		<InteractivePlot
			frame={frame}
			resting={frontier}
			geometry={geometry}
			view={benchmark}
			renderSvg={(content) => (
				<ValueSvg
					width={geometry.width}
					height={geometry.height}
					benchmark={benchmark}
				>
					{content}
				</ValueSvg>
			)}
		>
			{(focus) => (
				<ValueMarks
					focus={focus}
					scales={scales}
					frame={frame}
					frontierLine={showPareto ? frontierLine : null}
					note={note}
					layout={layout}
					view={view}
					benchmark={benchmark}
				/>
			)}
		</InteractivePlot>
	);
}

function plotGeometry(
	width: number,
	{ height, margin }: ChartLayout,
	{ x, y }: PlotScales,
): PlotGeometry {
	function place(point: ValuePoint) {
		return { x: x(point.costPerTaskUsd), y: y(point.score) };
	}
	return { width, height, insets: margin, place };
}

/** Drawn for a wide box until the script measures this one, and scaled to fit
 * it meanwhile, so the page is never wider than a phone. */
function ValueSvg({
	width,
	height,
	benchmark,
	children,
}: {
	width: number;
	height: number;
	benchmark: BenchmarkView;
	children: ReactNode;
}) {
	return (
		<LabelledGroupSvg
			width={width}
			height={height}
			viewBox={`0 0 ${width} ${height}`}
			aria-label={`Effective cost per task versus ${benchmark.scoreLabel}`}
			className="block max-w-full select-none"
		>
			{children}
		</LabelledGroupSvg>
	);
}

type MarksProps = {
	focus: ChartFocus;
	scales: PlotScales;
	frame: PlotFrame;
	/** The Pareto line, when it shows. */
	frontierLine: ReturnType<typeof useFrontierLine> | null;
	note: ScaleNote;
	layout: ChartLayout;
	view: OnScale;
	benchmark: BenchmarkView;
};

/** Everything inside the plot, drawn for the current focus. */
function ValueMarks(props: MarksProps) {
	const { focus, scales, frontierLine, note, layout } = props;
	const { view, benchmark } = props;
	const { width } = props.frame.size;
	const { x, y, right } = scales;
	// Shown points are projected once; the guides and pills share them.
	const crosshairs = shownCrosshairs(
		focus.details,
		(point) => pointReadouts(point, { x, y }, layout, width, benchmark),
		{ width, height: layout.height },
	);
	return (
		<>
			<Axes
				x={x}
				y={y}
				right={right}
				ticks={xTicks(x, view.cost.scale)}
				scale={view.cost.scale}
				layout={layout}
				readouts={crosshairs.map((c) => c.readouts)}
				axisLabel={benchmark.axisLabel}
			/>
			{frontierLine && <ParetoLine points={frontierLine} x={x} y={y} />}
			{view.offScale && <OffScaleNote x={right} note={note} />}
			<Crosshairs crosshairs={crosshairs} layout={layout} />
			<SeriesLines {...props} />
		</>
	);
}

function OffScaleNote({ x, note }: { x: number; note: ScaleNote }) {
	return (
		<text x={x} y={note.y} textAnchor="end" className="fill-muted text-16md">
			{note.text}
		</text>
	);
}

function Crosshairs({
	crosshairs,
	layout,
}: {
	crosshairs: readonly ShownCrosshair[];
	layout: ChartLayout;
}) {
	const colorOf = use(ModelColorContext);
	return crosshairs.map((c) => (
		<Crosshair
			key={c.solid ? "selected" : "shown"}
			readouts={c.readouts}
			layout={layout}
			color={colorOf(c.point.benchmark.family)}
			solid={c.solid}
		/>
	));
}

function SeriesLines({ frame, view, scales, focus, benchmark }: MarksProps) {
	return frame.series.map((s) => (
		<SeriesLine
			key={s.id}
			series={s}
			line={view.cutLines.get(s.id)}
			x={scales.x}
			y={scales.y}
			focus={focus}
			benchmark={benchmark}
		/>
	));
}
