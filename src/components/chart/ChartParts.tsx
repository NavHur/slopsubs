import type { ScaleLinear } from "d3-scale";
import type { ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { formatUsd } from "#/lib/format";
import type { Series } from "#/lib/series";
import type { ChartFocus } from "./chartFocus";
import { POINT_FADE_CLASS } from "./emphasis";
import { FocusablePoint } from "./FocusablePoint";
import { pointKey } from "./focusState";
import { type CostScore, markerPath, pathOf, type XScale } from "./geometry";
import { LINE_STYLE } from "./lineStyle";
import { capNotes } from "./pointPricing";
import { PointTarget } from "./PointTarget";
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
			className="stroke-fg"
			strokeWidth={2.5}
			strokeDasharray="10 6"
		/>
	);
}

/** A marker's radius, and the shown point's (px). */
const POINT_RADIUS = { plan: 6, estimated: 6, api: 4.5 };
const SHOWN_RADIUS = 8;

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
	const emphasis = focus.series(series);
	const runs = line ?? [series.points];
	return (
		<g opacity={emphasis.opacity} className={POINT_FADE_CLASS}>
			<g opacity={emphasis.lineOpacity} className="transition-opacity">
				<path
					d={runs.map((run) => pathOf(run, x, y)).join("")}
					fill="none"
					stroke={series.color}
					{...LINE_STYLE[series.pricing.footing]}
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
			className={POINT_FADE_CLASS}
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
	const { marker, footing } = series.pricing;
	const at = { x: x(point.costPerTaskUsd), y: y(point.score) };
	const radius = focus.isShown(point) ? SHOWN_RADIUS : POINT_RADIUS[footing];
	return (
		<FocusablePoint
			aria-label={pointLabel(series, point, benchmark)}
			{...focus.pointTarget(point)}
		>
			<PointTarget id={pointKey(point)} {...at} />
			<PricingMarker
				d={markerPath(marker, at.x, at.y, radius)}
				footing={footing}
				stroke={series.color}
			/>
		</FocusablePoint>
	);
}
