import { use } from "react";
import type { BenchmarkView } from "#/lib/benchmarks";
import { familyName } from "#/lib/families";
import { formatDuration, formatUsd } from "#/lib/format";
import { ModelColorContext } from "./chartColors";
import type { ChartFocus } from "./chartFocus";
import { POINT_FADE_CLASS } from "./emphasis";
import { FocusablePoint } from "./FocusablePoint";
import { pointKey } from "./focusState";
import { markerPath } from "./geometry";
import { LINE_STYLE } from "./lineStyle";
import { AXIS_IDS, type AxisId } from "./plotSpace";
import { capNotes } from "./pointPricing";
import { PointTarget } from "./PointTarget";
import { PricingMarker } from "./PricingMarker";
import { FLOOR_TITLE } from "./sceneLabels";
import {
	type EffortStep,
	MARKER_RADIUS_PX,
	type ScenePoint,
	type TradeoffScene,
} from "./tradeoffScene";

function axisTitle(id: AxisId, view: BenchmarkView): string {
	return id === "score" ? view.axisLabel : FLOOR_TITLE[id];
}

/** The gridlines and axes: everything behind the points. */
export function SceneFrame({ scene }: { scene: TradeoffScene }) {
	return (
		<g aria-hidden="true">
			<g className="stroke-grid" strokeWidth={1}>
				{scene.floorGrid.map(({ key, ...line }) => (
					<line key={key} {...line} />
				))}
				{scene.wallGrid.map(({ key, ...line }) => (
					<line key={key} {...line} />
				))}
			</g>
			<g className="stroke-fg" strokeWidth={2}>
				{Object.entries(scene.axes).map(([id, line]) => (
					<line key={id} {...line} />
				))}
			</g>
		</g>
	);
}

/** Width of the page-coloured outline round each axis label (px). */
const LABEL_HALO_PX = 4;

/**
 * The axes' tick labels and titles, drawn over everything else: a model
 * tag's leader runs out past the floor's edge, and where it passes a label
 * the label's halo, in the page's colour, breaks the leader round it.
 */
export function SceneLabels({
	scene,
	view,
}: {
	scene: TradeoffScene;
	/** Names the score axis. */
	view: BenchmarkView;
}) {
	return (
		<g
			aria-hidden="true"
			pointerEvents="none"
			className="stroke-bg"
			strokeWidth={LABEL_HALO_PX}
			strokeLinejoin="round"
			paintOrder="stroke"
		>
			<g className="fill-muted text-16md tabular-nums">
				{scene.tickLabels.map((label) => (
					<text
						key={label.key}
						x={label.x}
						y={label.y}
						textAnchor={label.anchor}
					>
						{label.text}
					</text>
				))}
			</g>
			<SceneTitles scene={scene} view={view} />
		</g>
	);
}

function SceneTitles({
	scene,
	view,
}: {
	scene: TradeoffScene;
	view: BenchmarkView;
}) {
	const titles = AXIS_IDS.flatMap((id) => {
		const title = scene.axisTitles[id];
		return title ? [{ id, title }] : [];
	});
	return (
		<g className="fill-fg text-16md font-bold">
			{titles.map(({ id, title }) => (
				<text
					key={id}
					x={title.x}
					y={title.y}
					textAnchor={title.anchor}
					transform={
						title.angle
							? `rotate(${title.angle} ${title.x} ${title.y})`
							: undefined
					}
				>
					{axisTitle(id, view)}
				</text>
			))}
		</g>
	);
}

/**
 * Each model's efforts joined low to high under each pricing, drawn as the
 * cost and score chart draws that pricing's lines.
 */
export function EffortLines({
	steps,
	focus,
}: {
	steps: readonly EffortStep[];
	focus: ChartFocus;
}) {
	return (
		<g aria-hidden="true" pointerEvents="none">
			{steps.map((step) => (
				<EffortLine key={step.key} step={step} focus={focus} />
			))}
		</g>
	);
}

function EffortLine({ step, focus }: { step: EffortStep; focus: ChartFocus }) {
	const { family, worthWeighing } = step;
	const colorOf = use(ModelColorContext);
	return (
		<line
			x1={step.x1}
			y1={step.y1}
			x2={step.x2}
			y2={step.y2}
			stroke={colorOf(family)}
			{...LINE_STYLE[step.pricing.footing]}
			opacity={focus.effortLine(family, worthWeighing)}
			className="transition-opacity"
		/>
	);
}

function pointLabel(
	{ point, pricing, worthWeighing }: ScenePoint,
	view: BenchmarkView,
) {
	const { benchmark } = point;
	return [
		familyName(benchmark.family),
		benchmark.effortLabel,
		pricing.label,
		`${formatUsd(point.costPerTaskUsd)} per task`,
		`${formatDuration(point.secondsPerTask)} per task`,
		`${view.scoreLabel} ${view.formatScore(point.score)}`,
		...capNotes(point),
		...(worthWeighing ? [] : ["beaten by another option"]),
	].join(", ");
}

/**
 * One option: the pricing's marker, filled to show its footing as on the
 * value chart (solid, half filled on an estimated cap, hollow at API
 * prices), smaller and faded when another beats it. Hover or focus previews
 * its details; click, Enter or Space pins them.
 */
export function TradeoffPoint({
	scenePoint,
	focus,
	view,
}: {
	scenePoint: ScenePoint;
	focus: ChartFocus;
	/** Names and formats the score for screen readers. */
	view: BenchmarkView;
}) {
	const { point, pricing, at, worthWeighing } = scenePoint;
	const color = use(ModelColorContext)(point.benchmark.family);
	const restingRadius = MARKER_RADIUS_PX[worthWeighing ? "worth" : "beaten"];
	const radius = focus.isShown(point) ? MARKER_RADIUS_PX.active : restingRadius;
	return (
		<g
			opacity={focus.option(point, worthWeighing)}
			className={POINT_FADE_CLASS}
		>
			<DropLine
				scenePoint={scenePoint}
				color={color}
				previewed={focus.preview === point}
			/>
			<FocusablePoint
				aria-label={pointLabel(scenePoint, view)}
				{...focus.pointTarget(point)}
				// A press on a point picks it rather than starting a turn.
				onPointerDown={(event) => event.stopPropagation()}
			>
				<PointTarget id={pointKey(point)} x={at.x} y={at.y} />
				<PricingMarker
					d={markerPath(pricing.marker, at.x, at.y, radius)}
					footing={pricing.footing}
					stroke={color}
				/>
			</FocusablePoint>
		</g>
	);
}

/**
 * The line down to the floor that reads an option's cost and time off the
 * grid. Only options worth weighing, and the previewed one, drop
 * one; a line under every option crowds the floor.
 */
function DropLine({
	scenePoint: { at, floor, worthWeighing },
	color,
	previewed,
}: {
	scenePoint: ScenePoint;
	color: string;
	previewed: boolean;
}) {
	if (!worthWeighing && !previewed) return null;
	return (
		<line
			x1={at.x}
			y1={at.y}
			x2={floor.x}
			y2={floor.y}
			stroke={color}
			strokeWidth={1.5}
			strokeOpacity={worthWeighing ? 0.4 : 0.25}
			pointerEvents="none"
		/>
	);
}
