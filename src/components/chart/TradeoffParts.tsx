import type { FamilyId } from "#/domain/model";
import type { BenchmarkView } from "#/lib/benchmarks";
import { familyColor, familyName } from "#/lib/families";
import { formatDuration, formatUsd } from "#/lib/format";
import { API_DASH } from "#/lib/series";
import type { ChartFocus } from "./chartFocus";
import { FocusablePoint } from "./FocusablePoint";
import { markerPath } from "./geometry";
import { AXIS_IDS, type AxisId } from "./plotSpace";
import { capNotes } from "./pointPricing";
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
					<line key={key} {...line} strokeDasharray="2 6" />
				))}
			</g>
			<g className="stroke-subtle" strokeWidth={1.5}>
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
			<g className="fill-muted text-12md tabular-nums">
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
		<g className="fill-subtle text-12md font-medium">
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

/** The model's colour pushed toward the text's: darker on a light page,
 * lighter on a dark one, so the options worth weighing stand off the grid. */
function strongColor(family: FamilyId): string {
	return `color-mix(in oklab, ${familyColor(family)} 75%, var(--color-fg))`;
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
	const { footing, lineWidth } = step.pricing;
	return (
		<line
			x1={step.x1}
			y1={step.y1}
			x2={step.x2}
			y2={step.y2}
			stroke={worthWeighing ? strongColor(family) : familyColor(family)}
			strokeWidth={worthWeighing ? lineWidth + 0.5 : lineWidth}
			strokeDasharray={footing === "api" ? API_DASH : undefined}
			opacity={focus.effortLine(family, worthWeighing)}
			className="transition-opacity"
		/>
	);
}

/** Touch-sized target around each point's marker. */
const HIT_RADIUS_PX = 12;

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
	const { family } = point.benchmark;
	const color = worthWeighing ? strongColor(family) : familyColor(family);
	const restingRadius = MARKER_RADIUS_PX[worthWeighing ? "worth" : "beaten"];
	const radius = focus.isShown(point) ? MARKER_RADIUS_PX.active : restingRadius;
	return (
		<g
			opacity={focus.option(point, worthWeighing)}
			className="transition-opacity"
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
				<circle cx={at.x} cy={at.y} r={HIT_RADIUS_PX} fill="transparent" />
				<PricingMarker
					d={markerPath(pricing.marker, at.x, at.y, radius)}
					footing={pricing.footing}
					stroke={color}
					className="group-focus-visible:stroke-fg"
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
			strokeOpacity={worthWeighing ? 0.4 : 0.25}
			pointerEvents="none"
		/>
	);
}
