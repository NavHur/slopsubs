import { cn } from "cn";
import { useMemo } from "react";
import type { TimedPoint } from "#/domain/tradeoffs";
import { linePoints, type ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { groupByModel, type Series } from "#/lib/series";
import { useChartFocus } from "./chartFocus";
import { ModelLegend } from "./ChartParts";
import { insetRect } from "./geometry";
import { PointTooltip } from "./PointTooltip";
import type { Angles } from "./projection";
import { TradeoffModelColumn } from "./TradeoffModelColumn";
import { EffortLines, SceneFrame, TradeoffPoint } from "./TradeoffParts";
import {
	hasModelColumn,
	type ScenePoint,
	tradeoffScene,
	tradeoffViewport,
} from "./tradeoffScene";
import { useCameraControls } from "./useCameraControls";
import { useChartRef } from "./useChartRef";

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
	const { ref, element, size } = useChartRef();
	const { width } = size;
	const viewport = useMemo(() => tradeoffViewport(width), [width]);
	const points = useMemo(() => linePoints(series), [series]);
	const scene = useMemo(
		() => tradeoffScene(series, angles, viewport),
		[series, angles, viewport],
	);
	const focus = useChartFocus(element, points);
	const { details } = focus;
	const shown = details && scene.points.find((p) => p.point === details.point);
	const selectedShown = details?.selected
		? requireProjection(scene.points, details.selected)
		: null;
	const plotArea = insetRect(viewport, viewport.padding);
	const models = useMemo(() => groupByModel(series), [series]);
	const camera = useCameraControls(angles, onAnglesChange);
	return (
		<div ref={ref} data-chart-width={width} className="relative">
			{/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- dragging or arrow keys turn the chart; its points stay buttons, which role=application would hide from browse mode */}
			<svg
				width={width}
				height={viewport.height}
				// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an SVG root cannot be a fieldset; role=img would hide the buttons inside
				role="group"
				aria-roledescription="3D chart"
				aria-label={`Cost, time and ${view.scoreLabel} per task. Arrow keys turn the chart.`}
				// oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the chart turns with the arrow keys, so it takes focus
				tabIndex={0}
				{...camera.handlers}
				className={cn(
					"block touch-pan-y select-none outline-none focus-visible:outline-1 focus-visible:outline-line",
					camera.dragging ? "cursor-grabbing" : "cursor-grab",
				)}
			>
				<SceneFrame scene={scene} view={view} />
				<EffortLines steps={scene.efforts} focus={focus} />
				{scene.points.map((p) => (
					<TradeoffPoint
						key={`${p.point.lineKey}/${p.point.benchmark.id}`}
						scenePoint={p}
						focus={focus}
						view={view}
					/>
				))}
				<TradeoffModelColumn
					scene={scene}
					viewport={viewport}
					models={models}
					focus={focus}
				/>
			</svg>
			{details && shown && (
				<PointTooltip
					shown={shown}
					selected={selectedShown}
					plot={plotArea}
					bounds={viewport}
					pinned={details.pinned}
					onClose={focus.closeDetails}
					view={view}
				/>
			)}
			{!hasModelColumn(width) && <ModelLegend models={models} focus={focus} />}
		</div>
	);
}

function requireProjection(
	points: readonly ScenePoint[],
	point: ValuePoint,
): ScenePoint {
	const projected = points.find((p) => p.point === point);
	if (!projected) {
		throw new Error(
			`Missing projection for ${point.lineKey}/${point.benchmark.id}`,
		);
	}
	return projected;
}
