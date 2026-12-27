import { textWidth, xTickLabelBox } from "./axisLabels";
import type { ChartLayout } from "./geometry";
import { type Box, clampSpan, overlaps, type Rect } from "./rects";

/** A point's value shown on an axis, in a block over the tick labels. */
export type AxisReadout = Rect & { text: string };
export type AxisReadouts = {
	x: AxisReadout;
	y: AxisReadout;
	/** The point's position in the chart, which the readouts sit level with. */
	at: { x: number; y: number };
};

const READOUT_PAD_PX = 14;
const READOUT_HEIGHT_PX = 22;
/** Gap between a y-axis readout and the plot. */
const Y_READOUT_GAP_PX = 4;

/**
 * Readouts for a point's value on each axis: the y one beside the plot level
 * with the point, the x one in the tick row under it, both inside the chart.
 */
export function axisReadouts(
	at: { x: number; y: number },
	text: { x: string; y: string },
	layout: ChartLayout,
	chartWidth: number,
): AxisReadouts {
	const xWidth = textWidth(text.x) + READOUT_PAD_PX;
	const yWidth = textWidth(text.y) + READOUT_PAD_PX;
	const xRow = xTickLabelBox(text.x, at.x, layout);
	return {
		at,
		x: {
			text: text.x,
			left: clampSpan(at.x - xWidth / 2, xWidth, 0, chartWidth),
			top: xRow.top + (xRow.height - READOUT_HEIGHT_PX) / 2,
			width: xWidth,
			height: READOUT_HEIGHT_PX,
		},
		y: {
			text: text.y,
			left: clampSpan(
				layout.margin.left - Y_READOUT_GAP_PX - yWidth,
				yWidth,
				0,
				chartWidth,
			),
			top: at.y - READOUT_HEIGHT_PX / 2,
			width: yWidth,
			height: READOUT_HEIGHT_PX,
		},
	};
}

const HORIZONTAL = { start: "left", size: "width" } as const;
const VERTICAL = { start: "top", size: "height" } as const;
/** Clear space left between two readouts pushed apart; matches `overlaps`. */
const PILL_GAP_PX = 2;

type Axis = typeof HORIZONTAL | typeof VERTICAL;

function nearestTo(target: number, starts: number[]) {
	let [best] = starts;
	for (const s of starts) {
		if (Math.abs(s - target) < Math.abs(best - target)) best = s;
	}
	return best;
}

/**
 * Where `moved` goes to clear every readout in `blockers` along `axis`: the
 * nearest start beside a blocker that stays in [0, max] and hits none, else
 * the nearest in-bounds one, else as near as fits.
 */
function clearStart(
	moved: AxisReadout,
	blockers: AxisReadout[],
	{ start, size }: Axis,
	max: number,
): number {
	const span = moved[size];
	const inBounds = blockers
		.flatMap((b) => [
			b[start] + b[size] + PILL_GAP_PX,
			b[start] - span - PILL_GAP_PX,
		])
		.filter((s) => s >= 0 && s + span <= max);
	const clear = inBounds.filter(
		(s) => !blockers.some((b) => overlaps(b, { ...moved, [start]: s })),
	);
	const pool = clear.length > 0 ? clear : inBounds;
	if (pool.length === 0) return clampSpan(moved[start], span, 0, max);
	return nearestTo(moved[start], pool);
}

/** `moved`, shifted along `axis` off any `fixed` readout it hits or kept as is. */
function clearPill(
	fixed: AxisReadout[],
	moved: AxisReadout,
	sibling: AxisReadout,
	axis: Axis,
	max: number,
): AxisReadout {
	if (!fixed.some((f) => overlaps(f, moved))) return moved;
	const blockers = [...fixed, sibling];
	return { ...moved, [axis.start]: clearStart(moved, blockers, axis, max) };
}

/**
 * `moved`'s readouts nudged off every one of `fixed` where they collide, the y
 * one vertically and the x one horizontally, by the least that clears them
 * and keeps them in `bounds`. The guides stay at the true values.
 */
export function separateReadouts(
	fixed: AxisReadouts,
	moved: AxisReadouts,
	bounds: Box,
): AxisReadouts {
	const obstacles = [fixed.x, fixed.y];
	const y = clearPill(obstacles, moved.y, moved.x, VERTICAL, bounds.height);
	const x = clearPill(obstacles, moved.x, y, HORIZONTAL, bounds.width);
	return { ...moved, x, y };
}
