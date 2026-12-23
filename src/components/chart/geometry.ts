import {
	type ScaleLinear,
	type ScaleLogarithmic,
	scaleLinear,
	scaleLog,
} from "d3-scale";
import type { ValuePoint } from "#/domain/value";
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
export function valueTagHeight() {
	return MIN_FILL_HEIGHT - WIDE_MARGIN.top - WIDE_MARGIN.bottom;
}
export const DEFAULT_HEIGHT = 620;
/** Compact plots are roughly square, kept within these heights (px). */
const COMPACT_MIN_HEIGHT = 360;
const COMPACT_MAX_HEIGHT = 480;
const COMPACT_HEIGHT_RATIO = 1.15;
/** Right margin holding the model tags beside a wide plot. */
export const LABEL_COLUMN_PX = 180;
/** Right margin without tags: room for half the last x-axis tick label. */
const PLOT_EDGE_PX = 24;
export const compactRightPx = {
	log: 12,
	linear: PLOT_EDGE_PX,
} satisfies Record<AxisScale, number>;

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

/** Tenth-pixel precision; also keeps SSR and client floats identical. */
export function px(value: number) {
	return Math.round(value * 10) / 10;
}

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

/** Writes the point `dx`, `dy` off a marker's centre. */
type At = (dx: number, dy: number) => string;

/** Each marker's path for radius `r`, around the centre `at` writes. */
const MARKER_PATHS = {
	circle: (at, r) =>
		`M${at(-r, 0)}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`,
	square: (at, r) => {
		const h = r * 0.9;
		return `M${at(-h, -h)}L${at(h, -h)}L${at(h, h)}L${at(-h, h)}Z`;
	},
	diamond: (at, r) => {
		const h = r * 1.25;
		return `M${at(0, -h)}L${at(h, 0)}L${at(0, h)}L${at(-h, 0)}Z`;
	},
	triangle: (at, r) => {
		const h = r * 1.3;
		return `M${at(0, -h)}L${at(h * 0.87, h / 2)}L${at(-h * 0.87, h / 2)}Z`;
	},
	cross: (at, r) => {
		const h = r * 1.2;
		const t = r * 0.4;
		return `M${at(-t, -h)}L${at(t, -h)}L${at(t, -t)}L${at(h, -t)}L${at(h, t)}L${at(t, t)}L${at(t, h)}L${at(-t, h)}L${at(-t, t)}L${at(-h, t)}L${at(-h, -t)}L${at(-t, -t)}Z`;
	},
	"triangle-down": (at, r) => {
		const h = r * 1.3;
		return `M${at(0, h)}L${at(h * 0.87, -h / 2)}L${at(-h * 0.87, -h / 2)}Z`;
	},
} satisfies Record<PointMarker, (at: At, r: number) => string>;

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
	function at(dx: number, dy: number) {
		return `${px(cx + dx)},${px(cy + dy)}`;
	}
	return MARKER_PATHS[marker](at, r);
}
