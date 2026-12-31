import { createContext } from "react";
import { px } from "./geometry";
import type { Point } from "./rects";

/** A point where a plot draws it, told apart from any other on the spot. */
export type Spot = Point & { id: string };

/** Where a plot draws its points, so each leaves its neighbors their room.
 * With null, no point takes a press. */
export const PlottedPoints = createContext<readonly Spot[] | null>(null);

/** How far to each side of its center a point still takes a press (px). */
const REACH_PX = 12;

/**
 * The corners of the area that picks `spot`: the square round it, less what is
 * nearer to one of `spots`. Points on one spot split what is left side by side.
 * Nearness is measured between the places points are drawn at, so a press goes
 * to the point that looks nearest, however crowded they are.
 */
export function nearestArea(spot: Spot, spots: readonly Spot[]): Point[] {
	const center = drawnAt(spot);
	const others = spots.map(drawnAt);
	let corners = squareRound(center);
	for (const other of others) {
		if (isCrowding(center, other) && !isOnSpot(center, other))
			corners = nearerPart(corners, center, other);
	}
	const sharing = others.filter((other) => isOnSpot(center, other));
	return sharing.length > 1 ? stripOf(corners, center, sharing) : corners;
}

/** Where a chart draws a spot's marker, rounded as it rounds it. Areas cut
 * between unrounded places can reach, once drawn, past the drawn midpoint. */
function drawnAt(spot: Spot): Spot {
	return { ...spot, x: px(spot.x), y: px(spot.y) };
}

function isOnSpot(a: Point, b: Point) {
	return a.x === b.x && a.y === b.y;
}

/** The upright strip of an area that is one point's, of those sharing it. */
function stripOf(
	corners: readonly Point[],
	{ id, y }: Spot,
	sharing: readonly Spot[],
): Point[] {
	const xs = corners.map((corner) => corner.x);
	const left = Math.min(...xs);
	const width = (Math.max(...xs) - left) / sharing.length;
	const from = left + sharing.findIndex((other) => other.id === id) * width;
	const to = from + width;
	const right = nearerPart(corners, { x: from + 1, y }, { x: from - 1, y });
	return nearerPart(right, { x: to - 1, y }, { x: to + 1, y });
}

function squareRound({ x, y }: Point): Point[] {
	return [
		{ x: x - REACH_PX, y: y - REACH_PX },
		{ x: x + REACH_PX, y: y - REACH_PX },
		{ x: x + REACH_PX, y: y + REACH_PX },
		{ x: x - REACH_PX, y: y + REACH_PX },
	];
}

/** Whether a corner of the square round one could be nearer to the other, as
 * it can be up to two half diagonals apart. */
function isCrowding(a: Point, b: Point) {
	return squaredDistance(a, b) < 8 * REACH_PX ** 2;
}

/** What of a convex outline lies nearer to `center` than to `other`. */
function nearerPart(
	corners: readonly Point[],
	center: Point,
	other: Point,
): Point[] {
	/** Falls evenly along an edge, and is 0 where the two are equally near. */
	function lead(corner: Point) {
		return squaredDistance(corner, other) - squaredDistance(corner, center);
	}
	return corners.flatMap((corner, index) => {
		const next = corners[(index + 1) % corners.length];
		const here = lead(corner);
		const there = lead(next);
		const kept = here >= 0 ? [corner] : [];
		return here * there < 0
			? [...kept, along(corner, next, here / (here - there))]
			: kept;
	});
}

function squaredDistance(a: Point, b: Point) {
	return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

/** The point `share` of the way from `a` to `b`. */
function along(a: Point, b: Point, share: number): Point {
	return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
}
