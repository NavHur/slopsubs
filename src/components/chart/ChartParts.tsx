import type { ScaleLinear } from "d3-scale";
import type { ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { formatUsd } from "#/lib/format";
import { API_DASH, type Series } from "#/lib/series";
import type { ChartFocus } from "./chartFocus";
import { FocusablePoint } from "./FocusablePoint";
import {
	type CostScore,
	markerPath,
	pathOf,
	px,
	type XScale,
} from "./geometry";
import { capNotes } from "./pointPricing";
import { PricingMarker } from "./PricingMarker";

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
	return [
		series.label,
		point.benchmark.effortLabel,
		`effective cost per task ${formatUsd(point.costPerTaskUsd)}`,
		`${benchmark.scoreLabel} ${benchmark.formatScore(point.score)}`,
		...capNotes(point),
	].join(", ");
}

/**
 * Hover or focus previews a point's details; click, Enter or Space pins them,
 * or unpins them.
 */
export function SeriesLine({
	series,
	line,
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
	const runs = line ?? [series.points];
	return (
		<g opacity={emphasis.opacity} className="transition-opacity">
			<g opacity={emphasis.lineOpacity} className="transition-opacity">
				<path
					d={runs.map((run) => pathOf(run, x, y)).join("")}
					fill="none"
					stroke={series.color}
					strokeWidth={lineWidth}
					strokeDasharray={footing === "api" ? API_DASH : undefined}
					opacity={footing === "api" ? 0.6 : 1}
				/>
			</g>
			<SeriesPoints
				pointOpacity={emphasis.pointOpacity}
				series={series}
				x={x}
				y={y}
				focus={focus}
				benchmark={benchmark}
			/>
		</g>
	);
}

function SeriesPoints({
	pointOpacity,
	series,
	x,
	y,
	focus,
	benchmark,
}: {
	series: Series;
	x: XScale;
	y: ScaleLinear<number, number>;
	focus: ChartFocus;
	benchmark: BenchmarkView;
	pointOpacity: ReturnType<ChartFocus["series"]>["pointOpacity"];
}) {
	return series.points.map((p) => (
		<g
			key={p.benchmark.id}
			opacity={pointOpacity(p)}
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
	));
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
