import { cn } from "cn";
import type { ScaleLinear } from "d3-scale";
import type { ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { familyLabId } from "#/lib/families";
import { formatUsd } from "#/lib/format";
import { API_DASH, type ModelGroup, type Series } from "#/lib/series";
import { ProviderLogo } from "../ProviderLogo";
import type { ChartFocus } from "./chartFocus";
import { ColorDot } from "./ColorDot";
import { FocusablePoint } from "./FocusablePoint";
import {
	type AxisReadouts,
	type AxisScale,
	type ChartLayout,
	type CostScore,
	markerPath,
	overlaps,
	pathOf,
	px,
	type Rect,
	TITLE_ROW_RISE_PX,
	X_TICK_LABEL_DROP_PX,
	type XScale,
	xTickLabelBox,
	Y_TICK_LABEL_GAP_PX,
	yTickLabelBox,
} from "./geometry";
import { PricingMarker } from "./PricingMarker";
import { type RovingItemProps, useRovingFocus } from "./rovingFocus";

export function Axes({
	x,
	y,
	right,
	ticks,
	scale,
	layout,
	readouts,
	axisLabel,
}: {
	x: XScale;
	y: ScaleLinear<number, number>;
	right: number;
	ticks: number[];
	scale: AxisScale;
	layout: ChartLayout;
	/** The shown points' values, which hide the tick labels they cover. */
	readouts: readonly AxisReadouts[];
	axisLabel: string;
}) {
	const { margin, height } = layout;
	const bottom = height - margin.bottom;
	const covered = (label: Rect) =>
		readouts.some((r) => overlaps(label, r.x) || overlaps(label, r.y));
	return (
		<g className="fill-muted text-[12px] tabular-nums">
			{y.ticks(layout.compact ? 5 : 6).map((t) => (
				<g key={t}>
					<line
						x1={margin.left}
						x2={right}
						y1={px(y(t))}
						y2={px(y(t))}
						className="stroke-grid"
						strokeDasharray="2 6"
					/>
					{!covered(yTickLabelBox(String(t), y(t), layout)) && (
						<text
							x={margin.left - Y_TICK_LABEL_GAP_PX}
							y={px(y(t))}
							dy="0.32em"
							textAnchor="end"
						>
							{t}
						</text>
					)}
				</g>
			))}
			<line
				x1={margin.left}
				x2={right}
				y1={bottom}
				y2={bottom}
				className="stroke-grid"
			/>
			{ticks
				.filter((t) => !covered(xTickLabelBox(formatUsd(t), x(t), layout)))
				.map((t) => (
					<text
						key={t}
						x={px(x(t))}
						y={bottom + X_TICK_LABEL_DROP_PX}
						textAnchor="middle"
					>
						{formatUsd(t)}
					</text>
				))}
			<text
				x={margin.left}
				y={margin.top - TITLE_ROW_RISE_PX}
				className="fill-subtle"
			>
				{axisLabel}
			</text>
			<text
				x={(margin.left + right) / 2}
				y={height - 6}
				textAnchor="middle"
				className="fill-subtle"
			>
				Effective cost per task (USD{scale === "log" ? ", log scale" : ""})
			</text>
		</g>
	);
}

export function ParetoLine({
	points,
	x,
	y,
}: {
	points: readonly CostScore[];
	x: XScale;
	y: ScaleLinear<number, number>;
}) {
	return (
		<path
			d={pathOf(points, x, y)}
			fill="none"
			className="stroke-subtle"
			strokeWidth={1}
			strokeDasharray="6 4"
		/>
	);
}

/** Touch-sized target around each 8px dot. */
const POINT_HIT_RADIUS = 12;

function pointLabel(
	series: Series,
	point: ValuePoint,
	benchmark: BenchmarkView,
): string {
	return `${series.label}, ${point.benchmark.effortLabel}, effective cost per task ${formatUsd(point.costPerTaskUsd)}, ${benchmark.scoreLabel} ${benchmark.formatScore(point.score)}`;
}

/**
 * Hover or focus previews a point's details; click, Enter or Space pins them,
 * or unpins them.
 */
export function SeriesLine({
	series,
	line = [series.points],
	x,
	y,
	focus,
	benchmark,
}: {
	series: Series;
	/** The runs its line draws: through its points, unless the plot's edge
	 * cuts it. */
	line?: readonly (readonly CostScore[])[];
	x: XScale;
	y: ScaleLinear<number, number>;
	focus: ChartFocus;
	/** Names and formats the points' scores for screen readers. */
	benchmark: BenchmarkView;
}) {
	const { footing, lineWidth } = series.pricing;
	const emphasis = focus.series(series);
	return (
		<g opacity={emphasis.opacity} className="transition-opacity">
			<g opacity={emphasis.lineOpacity} className="transition-opacity">
				<path
					d={line.map((run) => pathOf(run, x, y)).join("")}
					fill="none"
					stroke={series.color}
					strokeWidth={lineWidth}
					strokeDasharray={footing === "api" ? API_DASH : undefined}
					opacity={footing === "api" ? 0.6 : 1}
				/>
			</g>
			{series.points.map((p) => (
				<g
					key={p.benchmark.id}
					opacity={emphasis.pointOpacity(p)}
					className="transition-opacity"
				>
					<SeriesPoint
						series={series}
						point={p}
						x={x}
						y={y}
						focus={focus}
						benchmark={benchmark}
					/>
				</g>
			))}
		</g>
	);
}

function SeriesPoint({
	series,
	point,
	x,
	y,
	focus,
	benchmark,
}: {
	series: Series;
	point: ValuePoint;
	x: XScale;
	y: ScaleLinear<number, number>;
	focus: ChartFocus;
	benchmark: BenchmarkView;
}) {
	const { marker } = series.pricing;
	return (
		<FocusablePoint
			aria-label={pointLabel(series, point, benchmark)}
			{...focus.pointTarget(point)}
		>
			<circle
				cx={px(x(point.costPerTaskUsd))}
				cy={px(y(point.score))}
				r={POINT_HIT_RADIUS}
				fill="transparent"
			/>
			<PricingMarker
				d={markerPath(
					marker,
					x(point.costPerTaskUsd),
					y(point.score),
					focus.isShown(point) ? 6 : 4,
				)}
				footing={series.pricing.footing}
				stroke={series.color}
				className="group-focus-visible:stroke-fg"
			/>
		</FocusablePoint>
	);
}

const TAG_LOGO_SIZE = 14;

/** Hover or focus previews the model; click, Enter or Space pins it. */
export function ModelTag({
	model,
	from,
	at,
	focus,
	roving,
}: {
	model: ModelGroup;
	from: [number, number];
	at: [number, number];
	focus: ChartFocus;
	/** Its place among the chart's tags, one roving group. */
	roving: RovingItemProps;
}) {
	const { pinned, faded, tagOpacity } = focus.model(model.id);
	return (
		<FocusablePoint
			aria-pressed={pinned}
			aria-label={`Highlight ${model.name}`}
			{...focus.modelTarget(model.id)}
			roving={roving}
			// A press on a label pins it rather than starting a camera turn.
			onPointerDown={(event) => event.stopPropagation()}
			style={{ color: model.color }}
		>
			<g opacity={tagOpacity} className="transition-opacity">
				<line
					x1={from[0] + 6}
					y1={from[1]}
					x2={at[0] - 6}
					y2={at[1]}
					className="stroke-grid"
				/>
				<ProviderLogo
					lab={familyLabId(model.id)}
					x={at[0]}
					y={at[1] - TAG_LOGO_SIZE / 2}
					size={TAG_LOGO_SIZE}
				/>
			</g>
			<text
				x={at[0] + TAG_LOGO_SIZE + 5}
				y={at[1]}
				dy="0.32em"
				className={cn(
					"text-[13px] font-medium transition-colors group-focus-visible:underline",
					faded ? "fill-subtle" : "fill-fg",
				)}
			>
				{model.name}
			</text>
		</FocusablePoint>
	);
}

/**
 * Below-chart legend when tags are hidden: one entry per model, the entries
 * one roving group that `hintId` tells how to move through.
 */
export function ModelLegend({
	models,
	focus,
	hintId,
}: {
	models: readonly ModelGroup[];
	focus: ChartFocus;
	hintId: string;
}) {
	const roving = useRovingFocus([models.map((model) => model.id)]);
	return (
		<ul
			aria-label="Models"
			aria-describedby={hintId}
			data-model-legend=""
			className="mt-3 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[14px] font-medium"
		>
			{models.map((model) => (
				<li key={model.id} className="min-w-0">
					<LegendButton model={model} focus={focus} roving={roving(model.id)} />
				</li>
			))}
		</ul>
	);
}

function LegendButton({
	model,
	focus,
	roving,
}: {
	model: ModelGroup;
	focus: ChartFocus;
	roving: RovingItemProps;
}) {
	const { pinned, faded, legendOpacity } = focus.model(model.id);
	return (
		<button
			{...roving}
			type="button"
			aria-pressed={pinned}
			onClick={() => focus.toggleModel(model.id)}
			className="flex min-h-8 w-full items-center gap-2 text-left"
		>
			<span
				className="flex items-center gap-2 transition-opacity"
				style={{ opacity: legendOpacity }}
			>
				<ColorDot color={model.color} />
				<ProviderLogo lab={familyLabId(model.id)} />
			</span>
			<span
				className={cn(
					"truncate transition-colors",
					faded ? "text-subtle" : "text-fg",
				)}
			>
				{model.name}
			</span>
		</button>
	);
}
