import type { ScaleLinear } from "d3-scale";
import type { ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import { formatUsd } from "#/lib/format";
import {
	type AxisReadouts,
	axisReadouts,
	separateReadouts,
} from "./axisReadouts";
import type { ShownDetails } from "./chartFocus";
import type { ChartLayout, XScale } from "./geometry";
import type { Box } from "./rects";

/** A point's effective cost and score on the axes, in the tick formats. */
export function pointReadouts(
	point: ValuePoint,
	scales: { x: XScale; y: ScaleLinear<number, number> },
	layout: ChartLayout,
	chartWidth: number,
	benchmark: BenchmarkView,
): AxisReadouts {
	return axisReadouts(
		{ x: scales.x(point.costPerTaskUsd), y: scales.y(point.score) },
		{
			x: formatUsd(point.costPerTaskUsd),
			y: benchmark.formatScore(point.score),
		},
		layout,
		chartWidth,
	);
}

/** A shown point with its pills; the selected point's guides draw solid. */
export type ShownCrosshair = {
	point: ValuePoint;
	readouts: AxisReadouts;
	solid: boolean;
};

/**
 * The shown points' crosshairs, the selected one first. The hovered point's
 * pills move off the selected one's where they would cover them.
 */
export function shownCrosshairs(
	details: ShownDetails | null,
	project: (point: ValuePoint) => AxisReadouts,
	bounds: Box,
): ShownCrosshair[] {
	if (!details) return [];
	const readouts = project(details.point);
	const hovered = { point: details.point, readouts, solid: false };
	if (!details.selected) return [hovered];
	const selected = project(details.selected);
	return [
		{ point: details.selected, readouts: selected, solid: true },
		{ ...hovered, readouts: separateReadouts(selected, readouts, bounds) },
	];
}
