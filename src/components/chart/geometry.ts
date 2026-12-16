import {
	type ScaleLinear,
	type ScaleLogarithmic,
	scaleLinear,
	scaleLog,
} from "d3-scale";
import type { ValuePoint } from "#/domain/value";
import { formatUsd } from "#/lib/format";
import type { PointMarker } from "#/lib/series";
import type { Size } from "#/lib/useElementSize";

export const LABEL_GAP = 22;
/** Below this width model tags leave the plot for a legend underneath. */
const COMPACT_WIDTH = 640;

export type ModelNaming = "tags" | "legend";

export function modelNamingFor(
	width: number,
	labels: boolean,
	modelCount: number,
	tagHeight: number,
): ModelNaming {
	const fits = (modelCount - 1) * LABEL_GAP <= tagHeight;
	return labels && width >= COMPACT_WIDTH && fits ? "tags" : "legend";
}

/** Narrowest clear space between neighbouring x-axis tick labels. */
export const MIN_TICK_LABEL_GAP_PX = 12;

export type ChartLayout = {
	height: number;
	margin: { top: number; right: number; bottom: number; left: number };
	/** A phone-width plot: squarer, with fewer ticks. */
	compact: boolean;
};

/** Shortest plot worth drawing when the chart fills its container. */
export const MIN_FILL_HEIGHT = 420;
const WIDE_MARGIN = { top: 28, bottom: 52, left: 56 };
// Measuring the legend itself would let its height switch tags back on.
export const valueTagHeight = () =>
	MIN_FILL_HEIGHT - WIDE_MARGIN.top - WIDE_MARGIN.bottom;
export const DEFAULT_HEIGHT = 620;
/** Compact plots are roughly square, kept within these heights (px). */
const COMPACT_MIN_HEIGHT = 360;
const COMPACT_MAX_HEIGHT = 480;
const COMPACT_HEIGHT_RATIO = 1.15;
/** Right margin holding the model tags beside a wide plot. */
export const LABEL_COLUMN_PX = 180;
/** Right margin without tags: room for half the last x-axis tick label. */
const PLOT_EDGE_PX = 24;
export const compactRightPx: Record<AxisScale, number> = {
	log: 12,
	linear: PLOT_EDGE_PX,
};

/**
 * Sizes the plot to its container: narrow screens get a squarer plot; wide
 * ones with model tags fill the available height (the app shell) or fall
 * back to a fixed height when the page flows. A wide plot named by the
 * legend gives the tag column back to the plot and keeps the fixed height,
 * since the legend below it needs room the container does not have.
 */
export function chartLayout(
	{ width, height }: Size,
	modelNaming: ModelNaming,
	compactRight = compactRightPx.log,
): ChartLayout {
	if (width < COMPACT_WIDTH) {
		return {
			height: Math.round(
				Math.min(
					COMPACT_MAX_HEIGHT,
					Math.max(COMPACT_MIN_HEIGHT, width * COMPACT_HEIGHT_RATIO),
				),
			),
			margin: {
				top: 28,
				right: compactRight,
				bottom: 48,
				left: 36,
			},
			compact: true,
		};
	}
	const tags = modelNaming === "tags";
	return {
		height:
			tags && height >= MIN_FILL_HEIGHT ? Math.floor(height) : DEFAULT_HEIGHT,
		margin: {
			...WIDE_MARGIN,
			right: tags ? LABEL_COLUMN_PX : PLOT_EDGE_PX,
		},
		compact: false,
	};
}

export type XScale =
	| ScaleLogarithmic<number, number>
	| ScaleLinear<number, number>;

export type AxisScale = "log" | "linear";

/** The cost axis: its scale and the span of costs it shows. */
export type CostAxis = {
	scale: AxisScale;
	domain: readonly [number, number];
};

/** The cost axis that shows every one of `points`. */
export function costAxis(
	points: readonly ValuePoint[],
	scale: AxisScale,
): CostAxis {
	const costs = points.map((p) => p.costPerTaskUsd);
	const domain: [number, number] =
		scale === "log"
			? [Math.min(...costs) * 0.7, Math.max(...costs) * 1.4]
			: [0, Math.max(...costs) * 1.05];
	return { scale, domain };
}

/** The scales for `points` scored up the y axis, on the cost axis `cost`. */
export function makeScales(
	points: readonly ValuePoint[],
	cost: CostAxis,
	width: number,
	{ height, margin }: ChartLayout,
) {
	const scores = points.map((p) => p.score);
	const right = Math.max(margin.left + 100, width - margin.right);
	const x: XScale = (cost.scale === "log" ? scaleLog() : scaleLinear())
		.domain(cost.domain)
		.range([margin.left, right]);
	const y = scaleLinear()
		.domain([
			Math.floor(Math.min(...scores) / 10) * 10,
			Math.ceil(Math.max(...scores) / 10) * 10,
		])
		.range([height - margin.bottom, margin.top]);
	return { x, y, right };
}

/**
 * Mantissas of the log ticks within each decade, densest first: 1-2-5, then
 * the near-even 1-3, then decades alone.
 */
export const LOG_TICK_MANTISSAS = [[1, 2, 5], [1, 3], [1]] as const;
/** Linear tick counts tried, most first; d3 treats each as a hint. */
const LINEAR_TICK_COUNTS = [6, 5, 4, 3, 2, 1] as const;

/**
 * The densest ticks whose labels, at their estimated widths, keep at least
 * MIN_TICK_LABEL_GAP_PX apart: on a log axis 1-2-5 per decade, then 1-3,
 * then every decade, then every second or third decade and so on.
 */
export function xTicks(x: XScale, scale: AxisScale): number[] {
	const candidates = (
		scale === "linear" ? linearCandidates(x) : logCandidates(x.domain())
	).filter((ticks) => ticks.length > 0);
	const fitting = candidates.find((ticks) => labelsFit(ticks, x));
	// A lone label always fits. d3's own ticks cover a short log domain
	// that holds none of the mantissas, such as 0.0036–0.0048.
	return fitting ?? [middleOf(candidates.at(-1) ?? x.ticks())];
}

const middleOf = (ticks: readonly number[]) =>
	ticks[Math.floor(ticks.length / 2)];

function linearCandidates(x: XScale): number[][] {
	return LINEAR_TICK_COUNTS.map((count) => x.ticks(count));
}

function logCandidates([lo, hi]: number[]): number[][] {
	const byMantissas = LOG_TICK_MANTISSAS.map((mantissas) =>
		logTickValues(lo, hi, mantissas),
	);
	const decades = logTickValues(lo, hi, [1]);
	const strides = Array.from({ length: decades.length - 1 }, (_, i) => i + 2);
	const everyNthDecade = strides.map((stride) =>
		decades.filter((_, i) => i % stride === 0),
	);
	return [...byMantissas, ...everyNthDecade];
}

/** Every mantissa × power of ten within [lo, hi]; none when lo is not positive. */
export function logTickValues(
	lo: number,
	hi: number,
	mantissas: readonly number[],
): number[] {
	const ticks: number[] = [];
	if (!(lo > 0)) return ticks;
	for (
		let e = Math.floor(Math.log10(lo));
		e <= Math.ceil(Math.log10(hi));
		e++
	) {
		// toPrecision drops float noise such as 3 * 10 ** -3 = 0.0030000000000000005.
		const decade = mantissas.map((m) => Number((m * 10 ** e).toPrecision(12)));
		ticks.push(...decade.filter((tick) => tick >= lo && tick <= hi));
	}
	return ticks;
}

/** Whether each tick label clears the next by MIN_TICK_LABEL_GAP_PX. */
function labelsFit(ticks: readonly number[], x: XScale): boolean {
	return ticks.slice(1).every((tick, i) => {
		const prev = xTickLabelSpan(formatUsd(ticks[i]), x(ticks[i]));
		const next = xTickLabelSpan(formatUsd(tick), x(tick));
		return next.left - (prev.left + prev.width) >= MIN_TICK_LABEL_GAP_PX;
	});
}

/** Tenth-pixel precision; also keeps SSR and client floats identical. */
export const px = (value: number) => Math.round(value * 10) / 10;

/** Where a line runs: a cost and a score, on a point or between two. */
export type CostScore = Pick<ValuePoint, "costPerTaskUsd" | "score">;

export function pathOf(
	points: readonly CostScore[],
	x: XScale,
	y: (v: number) => number,
): string {
	return points
		.map(
			(p, i) => `${i ? "L" : "M"}${px(x(p.costPerTaskUsd))},${px(y(p.score))}`,
		)
		.join("");
}

/**
 * SVG path for a point marker of radius `r` centred on (cx, cy). Shapes are
 * scaled to look about as heavy as the circle.
 */
export function markerPath(
	marker: PointMarker,
	cx: number,
	cy: number,
	r: number,
): string {
	const at = (dx: number, dy: number) => `${px(cx + dx)},${px(cy + dy)}`;
	switch (marker) {
		case "circle":
			return `M${at(-r, 0)}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`;
		case "square": {
			const h = r * 0.9;
			return `M${at(-h, -h)}L${at(h, -h)}L${at(h, h)}L${at(-h, h)}Z`;
		}
		case "diamond": {
			const h = r * 1.25;
			return `M${at(0, -h)}L${at(h, 0)}L${at(0, h)}L${at(-h, 0)}Z`;
		}
		case "triangle": {
			const h = r * 1.3;
			return `M${at(0, -h)}L${at(h * 0.87, h / 2)}L${at(-h * 0.87, h / 2)}Z`;
		}
		case "cross": {
			const h = r * 1.2;
			const t = r * 0.4;
			return `M${at(-t, -h)}L${at(t, -h)}L${at(t, -t)}L${at(h, -t)}L${at(h, t)}L${at(t, t)}L${at(t, h)}L${at(-t, h)}L${at(-t, t)}L${at(-h, t)}L${at(-h, -t)}L${at(-t, -t)}Z`;
		}
		case "triangle-down": {
			const h = r * 1.3;
			return `M${at(0, h)}L${at(h * 0.87, -h / 2)}L${at(-h * 0.87, -h / 2)}Z`;
		}
	}
}

export type Box = { width: number; height: number };
export type Point = { x: number; y: number };
export type Insets = {
	top: number;
	right: number;
	bottom: number;
	left: number;
};

/** The inner rectangle left clear inside `bounds` by `insets`. */
export function insetRect(bounds: Box, insets: Insets): Rect {
	return {
		left: insets.left,
		top: insets.top,
		width: Math.max(0, bounds.width - insets.left - insets.right),
		height: Math.max(0, bounds.height - insets.top - insets.bottom),
	};
}

/** A span of `size` placed as near `start` as fits between `min` and `max`. */
function clampSpan(
	start: number,
	size: number,
	min: number,
	max: number,
): number {
	return Math.max(min, Math.min(start, max - size));
}

/** Space between a point and its tooltip. */
const TOOLTIP_GAP_PX = 14;
/** Closest a tooltip comes to the plot's or chart's edge. */
const TOOLTIP_EDGE_PX = 8;

type Placement = { left: number; top: number };
type Corner = "bottom-right" | "top-left";

function cornerPlacement(
	corner: Corner,
	area: Rect,
	tooltip: Box,
	bounds: Box,
): Placement {
	const rawLeft =
		corner === "bottom-right"
			? area.left + area.width - TOOLTIP_EDGE_PX - tooltip.width
			: area.left + TOOLTIP_EDGE_PX;
	const rawTop =
		corner === "bottom-right"
			? area.top + area.height - TOOLTIP_EDGE_PX - tooltip.height
			: area.top + TOOLTIP_EDGE_PX;
	return {
		left: clampSpan(
			rawLeft,
			tooltip.width,
			TOOLTIP_EDGE_PX,
			bounds.width - TOOLTIP_EDGE_PX,
		),
		top: clampSpan(
			rawTop,
			tooltip.height,
			TOOLTIP_EDGE_PX,
			bounds.height - TOOLTIP_EDGE_PX,
		),
	};
}

function inBottomRight(point: Point, area: Rect): boolean {
	return (
		point.x >= area.left + area.width / 2 &&
		point.y >= area.top + area.height / 2
	);
}

/** Whether `placement` keeps at least TOOLTIP_GAP_PX clear of `point`. */
function clearsPoint(
	placement: Placement,
	tooltip: Box,
	point: Point,
): boolean {
	return (
		point.x < placement.left - TOOLTIP_GAP_PX ||
		point.x > placement.left + tooltip.width + TOOLTIP_GAP_PX ||
		point.y < placement.top - TOOLTIP_GAP_PX ||
		point.y > placement.top + tooltip.height + TOOLTIP_GAP_PX
	);
}

function preferredCorner(
	order: readonly Corner[],
	area: Rect,
	tooltip: Box,
	bounds: Box,
	points: readonly Point[],
): Placement | undefined {
	if (
		tooltip.width + 2 * TOOLTIP_EDGE_PX > area.width ||
		tooltip.height + 2 * TOOLTIP_EDGE_PX > area.height
	)
		return undefined;
	return order
		.map((corner) => cornerPlacement(corner, area, tooltip, bounds))
		.find((placement) =>
			points.every((point) => clearsPoint(placement, tooltip, point)),
		);
}

/**
 * Docks a tooltip in a corner of `plot` so it stays off the data and never
 * covers `anchor`: bottom-right by default, top-left when `anchor` sits in
 * the bottom-right quadrant or too near the bottom-right card (and when
 * `avoid` would be covered by bottom-right while top-left clears both). On
 * compact charts where neither plot corner fits and clears `anchor`, it tries the outer
 * `bounds` corners and finally falls back around the point.
 */
export function tooltipPlacement({
	anchor,
	avoid = null,
	tooltip,
	plot,
	bounds,
}: {
	anchor: Point;
	/** A second point (e.g. pinned during comparison) to keep clear when a corner can avoid both. */
	avoid?: Point | null;
	tooltip: Box;
	plot: Rect;
	bounds: Box;
}): Placement {
	const order: readonly Corner[] = inBottomRight(anchor, plot)
		? ["top-left", "bottom-right"]
		: ["bottom-right", "top-left"];
	const chartRect: Rect = { left: 0, top: 0, ...bounds };
	const clearBoth = avoid
		? preferredCorner(order, plot, tooltip, bounds, [anchor, avoid])
		: undefined;
	return (
		clearBoth ??
		preferredCorner(order, plot, tooltip, bounds, [anchor]) ??
		preferredCorner(order, chartRect, tooltip, bounds, [anchor]) ??
		aroundPoint(anchor, tooltip, bounds)
	);
}

/** Fallback when no corner clears the point by the required gap. */
function aroundPoint(anchor: Point, tooltip: Box, bounds: Box): Placement {
	const left = clampSpan(
		anchor.x - tooltip.width / 2,
		tooltip.width,
		TOOLTIP_EDGE_PX,
		bounds.width - TOOLTIP_EDGE_PX,
	);
	const above = anchor.y - TOOLTIP_GAP_PX - tooltip.height;
	const below = anchor.y + TOOLTIP_GAP_PX;
	if (above >= TOOLTIP_EDGE_PX) return { left, top: above };
	if (below + tooltip.height <= bounds.height - TOOLTIP_EDGE_PX) {
		return { left, top: below };
	}
	const roomier = anchor.y > bounds.height / 2 ? above : below;
	return besidePlacement(anchor, tooltip, bounds) ?? { left, top: roomier };
}

function besidePlacement(
	anchor: Point,
	tooltip: Box,
	bounds: Box,
): Placement | null {
	const top = clampSpan(
		anchor.y - tooltip.height / 2,
		tooltip.height,
		TOOLTIP_EDGE_PX,
		bounds.height - TOOLTIP_EDGE_PX,
	);
	const right = anchor.x + TOOLTIP_GAP_PX;
	if (right + tooltip.width <= bounds.width - TOOLTIP_EDGE_PX) {
		return { left: right, top };
	}
	const left = anchor.x - TOOLTIP_GAP_PX - tooltip.width;
	return left >= TOOLTIP_EDGE_PX ? { left, top } : null;
}

export type Rect = { left: number; top: number; width: number; height: number };

/** Whether two boxes come within `gap` px of each other. */
export function overlaps(a: Rect, b: Rect, gap = 2): boolean {
	return (
		a.left < b.left + b.width + gap &&
		b.left < a.left + a.width + gap &&
		a.top < b.top + b.height + gap &&
		b.top < a.top + a.height + gap
	);
}

/**
 * Width of a short tabular label at the axis font size.
 * ceiling: estimated, not measured; measure the text if labels grow longer
 * than a price or a score, or the axis font changes. The off-scale note
 * leans on it too; it overestimates prose, so the note errs short.
 */
export const textWidth = (text: string) => text.length * 7;
export const TITLE_ROW_RISE_PX = 12;
export const TICK_LABEL_HEIGHT_PX = 16;
/** Height of the axis text above its baseline; tracks the 12px axis font. */
export const TICK_LABEL_ASCENT_PX = 12;
/** Baseline of the x-axis tick labels below the plot. */
export const X_TICK_LABEL_DROP_PX = 22;
/** Gap between the y-axis tick labels and the plot. */
export const Y_TICK_LABEL_GAP_PX = 12;

/** Horizontal extent of an x-axis tick label centred on its tick. */
function xTickLabelSpan(label: string, centerX: number) {
	const width = textWidth(label);
	return { left: centerX - width / 2, width };
}

export function xTickLabelBox(
	label: string,
	centerX: number,
	{ height, margin }: ChartLayout,
): Rect {
	return {
		...xTickLabelSpan(label, centerX),
		top: height - margin.bottom + X_TICK_LABEL_DROP_PX - TICK_LABEL_ASCENT_PX,
		height: TICK_LABEL_HEIGHT_PX,
	};
}

export function yTickLabelBox(
	label: string,
	centerY: number,
	{ margin }: ChartLayout,
): Rect {
	const width = textWidth(label);
	return {
		left: margin.left - Y_TICK_LABEL_GAP_PX - width,
		top: centerY - TICK_LABEL_HEIGHT_PX / 2,
		width,
		height: TICK_LABEL_HEIGHT_PX,
	};
}

/** A point's value shown on an axis, in a pill over the tick labels. */
export type AxisReadout = Rect & { text: string };
export type AxisReadouts = {
	x: AxisReadout;
	y: AxisReadout;
	/** The point's position in the chart, which the pills sit level with. */
	at: { x: number; y: number };
};

const READOUT_PAD_PX = 10;
const READOUT_HEIGHT_PX = 18;
/** Gap between a y-axis readout and the plot. */
const Y_READOUT_GAP_PX = 4;

/**
 * Pills for a point's value on each axis: the y one beside the plot level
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
/** Clear space left between two pills pushed apart; matches `overlaps`. */
const PILL_GAP_PX = 2;

type Axis = typeof HORIZONTAL | typeof VERTICAL;

const nearestTo = (target: number, starts: number[]) =>
	starts.reduce((best, s) =>
		Math.abs(s - target) < Math.abs(best - target) ? s : best,
	);

/**
 * Where `moved` goes to clear every pill in `blockers` along `axis`: the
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

/** `moved`, shifted along `axis` off any `fixed` pill it hits or kept as is. */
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
 * `moved`'s pills nudged off every pill of `fixed` where they collide, y
 * pills vertically and x pills horizontally, by the least that clears them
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
