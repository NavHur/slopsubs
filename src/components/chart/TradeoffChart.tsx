import { cn } from "cn";
import { useMemo } from "react";
import type { TimedPoint } from "#/domain/tradeoffs";
import type { ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import type { Series } from "#/lib/series";
import { pointKey } from "./focusState";
import type { Point } from "./geometry";
import { InteractivePlot, usePlotFrame } from "./InteractivePlot";
import { LabelledGroupSvg } from "./LabelledGroupSvg";
import type { Angles } from "./projection";
import { EffortLines, SceneFrame, TradeoffPoint } from "./TradeoffParts";
import { tradeoffScene, tradeoffViewport } from "./tradeoffScene";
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
	// The page's Labels setting belongs to the line chart, so this one tags its
	// models whenever it is wide enough.
	const { ref, element, size, modelKey } = usePlotFrame({ labels: true });
	const { width } = size;
	const viewport = useMemo(
		() => tradeoffViewport(width, modelKey),
		[width, modelKey],
	);
	const scene = useMemo(
		() => tradeoffScene(series, angles, viewport),
		[series, angles, viewport],
	);
	const placed = useMemo(
		() => new Map<ValuePoint, Point>(scene.points.map((p) => [p.point, p.at])),
		[scene],
	);
	const camera = useCameraControls(angles, onAnglesChange);
	return (
		<div ref={ref} data-chart-width={width} className="relative">
			<InteractivePlot
				element={element}
				modelKey={modelKey}
				series={series}
				geometry={{
					width,
					height: viewport.height,
					insets: viewport.padding,
					place: (point) => placed.get(point),
				}}
				view={view}
				svg={(content) => (
					// oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- dragging or arrow keys turn the chart; its points stay buttons, which role=application would hide from browse mode
					<LabelledGroupSvg
						width={width}
						height={viewport.height}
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
						{content}
					</LabelledGroupSvg>
				)}
			>
				{(focus) => (
					<>
						<SceneFrame scene={scene} view={view} />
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
				)}
			</InteractivePlot>
		</div>
	);
}
