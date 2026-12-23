import { cn } from "cn";
import { type ReactNode, useMemo } from "react";
import type { TimedPoint } from "#/domain/tradeoffs";
import type { ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import type { Series } from "#/lib/series";
import type { ChartFocus } from "./chartFocus";
import { pointKey } from "./focusState";
import { InteractivePlot } from "./InteractivePlot";
import { LabelledGroupSvg } from "./LabelledGroupSvg";
import { type PlotFrame, usePlotFrame } from "./plotFrame";
import type { Angles } from "./projection";
import type { Point } from "./rects";
import {
	EffortLines,
	SceneFrame,
	SceneLabels,
	TradeoffPoint,
} from "./TradeoffParts";
import {
	type TradeoffScene,
	tradeoffScene,
	tradeoffTagHeight,
	tradeoffViewport,
} from "./tradeoffScene";
import { useCameraControls } from "./useCameraControls";

/**
 * Every option's cost, time and score in one turnable cube. Options another
 * is no worse than on every measure and better than on one fade. Drag or use
 * the arrow keys to turn it; the camera's angles belong to the caller, so the
 * view presets and the PNG export share them.
 */
export function TradeoffChart({
	series,
	angles,
	onAnglesChange,
	view,
}: {
	/** Every line's timed options, styled as the page draws the line. */
	series: readonly [Series<TimedPoint>, ...Series<TimedPoint>[]];
	angles: Angles;
	onAnglesChange: (angles: Angles) => void;
	/** The benchmark the points score on. */
	view: BenchmarkView;
}) {
	const frame = usePlotFrame(series, {
		labels: true,
		tagHeight: tradeoffTagHeight,
	});
	const { ref, size } = frame;
	const { width } = size;
	const { viewport, scene, placed } = useTradeoffScene(series, angles, frame);
	const camera = useCameraControls(angles, onAnglesChange);
	return (
		<div ref={ref} data-chart-width={width} className="relative">
			<InteractivePlot
				frame={frame}
				geometry={{
					width,
					height: viewport.height,
					insets: viewport.padding,
					place: (point) => placed.get(point),
				}}
				view={view}
				renderSvg={(content) => (
					<SceneSvg
						scene={scene}
						view={view}
						width={width}
						height={viewport.height}
						camera={camera}
					>
						{content}
					</SceneSvg>
				)}
			>
				{(focus) => <SceneMarks scene={scene} focus={focus} view={view} />}
			</InteractivePlot>
		</div>
	);
}

/** The scene for these angles and size, and where it draws each point. */
function useTradeoffScene(
	series: readonly [Series<TimedPoint>, ...Series<TimedPoint>[]],
	angles: Angles,
	{ size: { width }, modelNaming }: PlotFrame,
) {
	const viewport = useMemo(
		() => tradeoffViewport(width, modelNaming),
		[width, modelNaming],
	);
	const scene = useMemo(
		() => tradeoffScene(series, angles, viewport),
		[series, angles, viewport],
	);
	const placed = useMemo(
		() => new Map<ValuePoint, Point>(scene.points.map((p) => [p.point, p.at])),
		[scene],
	);
	return { viewport, scene, placed };
}

/** The chart's SVG root, which the camera turns; axis labels paint last. */
function SceneSvg({
	scene,
	view,
	width,
	height,
	camera,
	children,
}: {
	scene: TradeoffScene;
	view: BenchmarkView;
	width: number;
	height: number;
	camera: ReturnType<typeof useCameraControls>;
	children: ReactNode;
}) {
	return (
		// oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- dragging or arrow keys turn the chart; its points stay buttons, which role=application would hide from browse mode
		<LabelledGroupSvg
			width={width}
			height={height}
			aria-roledescription="3D chart"
			aria-label={`Cost, time and ${view.scoreLabel} per task. Arrow keys turn the chart.`}
			// oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the chart turns with the arrow keys, so it takes focus
			tabIndex={0}
			{...camera.handlers}
			className={cn(
				"block touch-pan-y select-none",
				camera.dragging ? "cursor-grabbing" : "cursor-grab",
			)}
		>
			{children}
			<SceneLabels scene={scene} view={view} />
		</LabelledGroupSvg>
	);
}

function SceneMarks({
	scene,
	focus,
	view,
}: {
	scene: TradeoffScene;
	focus: ChartFocus;
	view: BenchmarkView;
}) {
	return (
		<>
			<SceneFrame scene={scene} />
			<EffortLines steps={scene.efforts} focus={focus} />
			{scene.points.map((p) => (
				<TradeoffPoint
					key={pointKey(p.point)}
					scenePoint={p}
					focus={focus}
					view={view}
				/>
			))}
		</>
	);
}
