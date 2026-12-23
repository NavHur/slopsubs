import { type Box, clampSpan, type Point, type Rect } from "./rects";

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
	/** A second point (e.g. pinned during comparison) to keep clear when a plot corner can avoid both. */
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
