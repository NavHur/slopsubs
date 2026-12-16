import type { AxisId } from "./plotSpace";
import { type Angles, type Camera, project, type Vec3 } from "./projection";

/** The axes that run along the floor; the score axis rises from it. */
export type FloorAxisId = Exclude<AxisId, "score">;

/** A direction on the SVG: x to the right, y down. */
export type ScreenVector = { x: number; y: number };

/**
 * Where a floor axis is drawn and labelled: on whichever of its two parallel
 * floor edges lies on the floor's lower outline on screen. Every point rises
 * from the floor, which the camera keeps upright, so nothing is drawn below
 * that outline, and labels set off the edge outward stay clear of the points.
 */
export type FloorAxisSide = {
	/** The point `t` plot units along the edge, from the axis's low end. */
	at: (t: number) => Vec3;
	/** The unit direction the labels stand off the edge in: across it, away
	 * from the floor. */
	outward: ScreenVector;
	/** The edge's slope on screen in degrees, turned to read left to right. */
	angle: number;
};

/** Below this, a length on screen counts as none: the camera sees the floor
 * edge-on and every floor edge lies on one line. */
const EDGE_ON = 1e-6;
const DEGREES_PER_RADIAN = 180 / Math.PI;

/** A point on the floor, `along` the axis and `across` it, each -1..1. */
function floorPoint(id: FloorAxisId, along: number, across: number): Vec3 {
	return id === "minutes" ? [along, across, 0] : [across, along, 0];
}

export function floorAxisSide(id: FloorAxisId, angles: Angles): FloorAxisSide {
	// Directions only, so a unit camera at the origin will do.
	const camera: Camera = { ...angles, scale: 1, x: 0, y: 0 };
	const toward = (v: Vec3) => project(v, camera);
	const run = toward(floorPoint(id, 1, 0));
	const outward = downAcross({ x: run.x, y: run.y });
	// The floor lies across the edge from this direction.
	const across = toward(floorPoint(id, 0, 1));
	const facing = outward.x * across.x + outward.y * across.y;
	const side =
		Math.abs(facing) > EDGE_ON
			? Math.sign(facing)
			: // Edge-on, both edges draw as one line: take the nearer.
				Math.sign(across.depth) || 1;
	return {
		at: (t) => floorPoint(id, -1 + t, side),
		outward,
		angle: readingAngle(Math.atan2(run.y, run.x) * DEGREES_PER_RADIAN),
	};
}

const DOWN: ScreenVector = { x: 0, y: 1 };

/** The unit vector across `run` that points down the screen, or right when
 * `run` is upright; down when the axis is seen end-on and has no run. */
function downAcross(run: ScreenVector): ScreenVector {
	const length = Math.hypot(run.x, run.y);
	if (length < EDGE_ON) return DOWN;
	const across = { x: -run.y / length, y: run.x / length };
	const flip = Math.abs(across.y) > EDGE_ON ? across.y < 0 : across.x < 0;
	return flip ? { x: -across.x, y: -across.y } : across;
}

const HALF_TURN_DEG = 180;
const QUARTER_TURN_DEG = 90;

/** `degrees` turned by a half turn if needed to lie in [-90, 90), so text
 * set at that angle reads left to right. */
function readingAngle(degrees: number): number {
	if (degrees >= QUARTER_TURN_DEG) return degrees - HALF_TURN_DEG;
	if (degrees < -QUARTER_TURN_DEG) return degrees + HALF_TURN_DEG;
	return degrees;
}
