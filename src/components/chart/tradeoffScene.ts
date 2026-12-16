import * as Arr from "effect/Array";
import type { FamilyId } from "#/domain/model";
import { type TimedPoint, tradeoffFrontier } from "#/domain/tradeoffs";
import { linePoints } from "#/domain/value";
import { formatUsd } from "#/lib/format";
import type { PricingStyle, Series } from "#/lib/series";
import {
	type FloorAxisId,
	type FloorAxisSide,
	floorAxisSide,
	type ScreenVector,
} from "./floorAxes";
import { pointKey } from "./focusState";
import {
	LABEL_COLUMN_PX,
	type ModelNaming,
	type Point,
	TICK_LABEL_HEIGHT_PX,
	textWidth,
} from "./geometry";
import { AXES, type AxisId, FRAME_ANCHORS, plotSpace } from "./plotSpace";
import {
	type Angles,
	type Camera,
	fitCamera,
	type Projected,
	project,
	projectedLength,
	RADIANS_PER_DEGREE,
	unitCamera,
	type Vec3,
	type Viewport,
} from "./projection";

/** What each floor axis's title says. */
export const FLOOR_TITLE: Record<FloorAxisId, string> = {
	minutes: "Time per task (min)",
	cost: "Cost per task (log)",
};

/** Room around the cube for tick labels and the axis titles (px). */
const PADDING = { top: 36, right: 48, bottom: 46, left: 56 };

/** Heights of the plot at narrow and wide widths; between them it keeps
 * this shape, a little wider than tall. */
const MIN_HEIGHT_PX = 300;
const MAX_HEIGHT_PX = 620;
const HEIGHT_PER_WIDTH = 0.62;

export function tradeoffTagHeight(width: number) {
	const { height, padding } = tradeoffViewport(width, "tags");
	return height - padding.top - padding.bottom;
}

/** The plot's size, with room on its right for model tags when they show. */
export function tradeoffViewport(
	width: number,
	modelNaming: ModelNaming,
): Viewport {
	const height = Math.round(
		Math.min(MAX_HEIGHT_PX, Math.max(MIN_HEIGHT_PX, width * HEIGHT_PER_WIDTH)),
	);
	const right = modelNaming === "tags" ? LABEL_COLUMN_PX : PADDING.right;
	return { width, height, padding: { ...PADDING, right } };
}

/** An axis drawn shorter than this is seen nearly end-on, where its labels
 * would pile onto each other, so they hide. */
export const MIN_LABELLED_AXIS_PX = 60;

export type Segment = { x1: number; y1: number; x2: number; y2: number };

export type TickLabel = Point & {
	key: string;
	text: string;
	anchor: "middle" | "end";
};

/** An axis's title: its baseline's anchor point, and the angle in degrees it
 * is turned by about that point to run along its axis. */
export type AxisTitle = Point & { anchor: "start" | "middle"; angle: number };

export type ScenePoint = {
	point: TimedPoint;
	/** How its line's pricing draws. */
	pricing: PricingStyle;
	at: Projected;
	/** Where the point's drop line meets the floor. */
	floor: Point;
	/** No other option is as cheap, as fast and as smart, and better on one. */
	worthWeighing: boolean;
};

/** One step between two efforts of a model under one pricing. */
export type EffortStep = Segment & {
	key: string;
	family: FamilyId;
	pricing: PricingStyle;
	/** Both ends are worth weighing. */
	worthWeighing: boolean;
};

/** A gridline, keyed by its axis and tick value so it survives a drag. */
export type GridLine = Segment & { key: string };

/**
 * Everything the trade-off chart draws for one camera angle, already on the
 * SVG: the floor and wall gridlines, the three axes, the labels of the axes
 * not seen end-on, each effort line, and the points from back to front.
 */
export type TradeoffScene = {
	floorGrid: GridLine[];
	wallGrid: GridLine[];
	axes: Record<AxisId, Segment>;
	tickLabels: TickLabel[];
	/** Each labelled axis's title, along its axis past its tick labels. */
	axisTitles: Partial<Record<AxisId, AxisTitle>>;
	efforts: EffortStep[];
	/** Far to near, so nearer points paint over farther ones. */
	points: ScenePoint[];
};

const AXIS_IDS = Object.keys(AXES) as AxisId[];

export function tradeoffScene(
	series: readonly [Series<TimedPoint>, ...Series<TimedPoint>[]],
	angles: Angles,
	viewport: Viewport,
): TradeoffScene {
	const points = linePoints(series);
	const space = plotSpace(points);
	const placements = series.map((s) =>
		Arr.map(s.points, (point) => ({
			point,
			pricing: s.pricing,
			position: space.position(point),
		})),
	);
	const sides = {
		minutes: floorAxisSide("minutes", angles),
		cost: floorAxisSide("cost", angles),
	};
	const scoreBase = leftCorner(angles);
	const scoreTop: Vec3 = [scoreBase[0], scoreBase[1], AXES.score[1][2]];
	const oppositeTop: Vec3 = [scoreTop[0], -scoreTop[1], scoreTop[2]];
	// The points too: a high one over the far corner rises above the frame.
	const camera = fitWithTitles(
		angles,
		[
			...FRAME_ANCHORS,
			scoreTop,
			oppositeTop,
			...placements.flat().map((p) => p.position),
		],
		viewport,
		sides,
		space.ticks,
	);
	const frontier = tradeoffFrontier(points);
	const place = ({
		point,
		pricing,
		position: [x, y, z],
	}: (typeof placements)[number][number]): ScenePoint => ({
		point,
		pricing,
		at: project([x, y, z], camera),
		floor: project([x, y, 0], camera),
		worthWeighing: frontier.has(point),
	});
	const lines = placements.map((line) => Arr.map(line, place));
	const scenePoints = lines.flat().sort((a, b) => a.at.depth - b.at.depth);
	const labelled = AXIS_IDS.filter((id) => isLabelled(id, camera));
	const ticks = axisTicks(space.ticks);
	const floorAxis = (id: FloorAxisId) =>
		segment(sides[id].at(0), sides[id].at(2), camera);
	return {
		floorGrid: [
			...ticks.cost.map(({ key, at: y }) =>
				gridLine(key, [-1, y, 0], [1, y, 0], camera),
			),
			...ticks.minutes.map(({ key, at: x }) =>
				gridLine(key, [x, -1, 0], [x, 1, 0], camera),
			),
		],
		wallGrid: ticks.score.map(({ key, at: z }) =>
			gridLine(key, [scoreBase[0], -1, z], [scoreBase[0], 1, z], camera),
		),
		axes: {
			minutes: floorAxis("minutes"),
			cost: floorAxis("cost"),
			score: segment(scoreBase, scoreTop, camera),
		},
		tickLabels: labelled.flatMap((id) =>
			id === "score"
				? scoreTickLabels(space.ticks, camera, scoreBase)
				: floorTickLabels(id, sides[id], space.ticks, camera),
		),
		axisTitles: Object.fromEntries(
			labelled.map((id) => [
				id,
				id === "score"
					? scoreTitle(space.ticks, camera, scoreBase, scoreTop)
					: floorTitle(id, sides[id], space.ticks, camera),
			]),
		),
		efforts: linesInPaintOrder(lines).flatMap(effortSteps),
		points: scenePoints,
	};
}

function isLabelled(id: AxisId, camera: Camera): boolean {
	const [start, end] = AXES[id];
	return projectedLength(start, end, camera) >= MIN_LABELLED_AXIS_PX;
}

function segment(a: Vec3, b: Vec3, camera: Camera): Segment {
	const start = project(a, camera);
	const end = project(b, camera);
	return { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
}

function gridLine(key: string, a: Vec3, b: Vec3, camera: Camera): GridLine {
	return { key, ...segment(a, b, camera) };
}

type GridTick = { key: string; at: number };

type Ticks = ReturnType<typeof plotSpace>["ticks"];

/** Each tick's coordinate on its own axis, in plot units. */
function axisTicks(ticks: Ticks): Record<AxisId, GridTick[]> {
	const tick = (id: AxisId, t: Ticks[AxisId][number], offset: number) => ({
		key: `${id}-${t.value}`,
		at: offset + t.at,
	});
	return {
		minutes: ticks.minutes.map((t) => tick("minutes", t, -1)),
		cost: ticks.cost.map((t) => tick("cost", t, -1)),
		score: ticks.score.map((t) => tick("score", t, 0)),
	};
}

const TICK_TEXT: Record<AxisId, (value: number) => string> = {
	minutes: String,
	cost: formatUsd,
	score: String,
};

/** How a score tick's label stands off the axis, to its left (px). */
const SCORE_TICK_OFFSET = { dx: -9, dy: 4 };
/** Gap between a floor axis and its tick labels, and between those and the
 * axis's title (px). */
const TICK_GAP_PX = 7;
const TITLE_GAP_PX = 6;
/** Drop from a 12px label's middle to its baseline (px). */
const MIDDLE_TO_BASELINE_PX = 4;

function scoreTickLabels(
	ticks: Ticks,
	camera: Camera,
	corner: Vec3,
): TickLabel[] {
	return ticks.score.map((tick) => {
		const at = project([corner[0], corner[1], tick.at], camera);
		return {
			key: `score-${tick.value}`,
			x: at.x + SCORE_TICK_OFFSET.dx,
			y: at.y + SCORE_TICK_OFFSET.dy,
			text: TICK_TEXT.score(tick.value),
			anchor: "end",
		};
	});
}

function leftCorner(angles: Angles): Vec3 {
	const camera = unitCamera(angles);
	return FRAME_ANCHORS.filter((p) => p[2] === 0).reduce((left, p) =>
		project(p, camera).x < project(left, camera).x ? p : left,
	);
}

function widestTickLabel(id: AxisId, ticks: Ticks): number {
	return Math.max(
		0,
		...ticks[id].map((t) => textWidth(TICK_TEXT[id](t.value))),
	);
}

function scoreTitle(
	ticks: Ticks,
	camera: Camera,
	bottom: Vec3,
	upper: Vec3,
): AxisTitle {
	const base = project(bottom, camera);
	const top = project(upper, camera);
	const widest = widestTickLabel("score", ticks);
	const ticksLeft = base.x + SCORE_TICK_OFFSET.dx - widest;
	// Turned a quarter turn back, the text's foot faces the tick labels.
	const foot = TICK_LABEL_HEIGHT_PX / 2 - MIDDLE_TO_BASELINE_PX;
	return {
		x: ticksLeft - TITLE_GAP_PX - foot,
		y: (base.y + top.y) / 2,
		anchor: "middle",
		angle: -90,
	};
}

/** How far a label's box reaches from its middle in the unit direction
 * `toward`. */
function reach(toward: ScreenVector, width: number): number {
	return (
		(Math.abs(toward.x) * width + Math.abs(toward.y) * TICK_LABEL_HEIGHT_PX) / 2
	);
}

/** A label's baseline anchor, its middle `distance` px off `from`. */
function standOff(from: Point, toward: ScreenVector, distance: number): Point {
	return {
		x: from.x + toward.x * distance,
		y: from.y + toward.y * distance + MIDDLE_TO_BASELINE_PX,
	};
}

/** Each tick's label, centred just off the axis's edge, outward. */
function floorTickLabels(
	id: FloorAxisId,
	side: FloorAxisSide,
	ticks: Ticks,
	camera: Camera,
): TickLabel[] {
	return ticks[id].map((tick) => {
		const text = TICK_TEXT[id](tick.value);
		const distance = TICK_GAP_PX + reach(side.outward, textWidth(text));
		const at = project(side.at(tick.at), camera);
		return {
			key: `${id}-${tick.value}`,
			...standOff(at, side.outward, distance),
			text,
			anchor: "middle",
		};
	});
}

function titleDistance(id: FloorAxisId, side: FloorAxisSide, ticks: Ticks) {
	const widest = widestTickLabel(id, ticks);
	// A tick label's middle sits one reach off the gap, so its far side is two.
	return (
		TICK_GAP_PX +
		2 * reach(side.outward, widest) +
		TITLE_GAP_PX +
		TICK_LABEL_HEIGHT_PX / 2
	);
}

/** Passes of refitting: each shrink of the cube nudges how far the titles
 * overhang it, so the padding is re-measured against the latest camera. */
const TITLE_FIT_PASSES = 4;

/** Room the floor titles need past the cube's outermost anchors, measured
 * on `camera`: only how far each title's turned box overhangs. */
function titleOverhang(
	sides: Record<FloorAxisId, FloorAxisSide>,
	ticks: Ticks,
	camera: Camera,
	anchors: readonly Vec3[],
): Viewport["padding"] {
	const screen = anchors.map((anchor) => project(anchor, camera));
	const cube = {
		left: Math.min(...screen.map((p) => p.x)),
		right: Math.max(...screen.map((p) => p.x)),
		bottom: Math.max(...screen.map((p) => p.y)),
	};
	const overhang = { top: 0, right: 0, bottom: 0, left: 0 };
	for (const id of ["minutes", "cost"] as const) {
		const side = sides[id];
		const extent = titleDistance(id, side, ticks) + TICK_LABEL_HEIGHT_PX / 2;
		const middle = project(side.at(1), camera);
		const centre = {
			x: middle.x + side.outward.x * extent,
			y: middle.y + side.outward.y * extent,
		};
		// The title is centred on the edge and turned with it, so half its
		// length runs along the slope.
		const turn = side.angle * RADIANS_PER_DEGREE;
		const half = textWidth(FLOOR_TITLE[id]) / 2;
		const alongX = Math.abs(Math.cos(turn)) * half;
		const alongY = Math.abs(Math.sin(turn)) * half;
		overhang.left = Math.max(overhang.left, cube.left - (centre.x - alongX));
		overhang.right = Math.max(overhang.right, centre.x + alongX - cube.right);
		overhang.bottom = Math.max(
			overhang.bottom,
			centre.y + alongY - cube.bottom,
		);
	}
	return overhang;
}

function fitWithTitles(
	angles: Angles,
	anchors: readonly Vec3[],
	viewport: Viewport,
	sides: Record<FloorAxisId, FloorAxisSide>,
	ticks: Ticks,
): Camera {
	let camera = fitCamera(angles, anchors, viewport);
	for (let pass = 0; pass < TITLE_FIT_PASSES; pass++) {
		const need = titleOverhang(sides, ticks, camera, anchors);
		const { padding } = viewport;
		camera = fitCamera(angles, anchors, {
			...viewport,
			padding: {
				...padding,
				left: Math.max(padding.left, need.left),
				right: Math.max(padding.right, need.right),
				bottom: Math.max(padding.bottom, need.bottom),
			},
		});
	}
	return camera;
}

/** The title along the axis's middle, outward past its widest tick label. */
function floorTitle(
	id: FloorAxisId,
	side: FloorAxisSide,
	ticks: Ticks,
	camera: Camera,
): AxisTitle {
	const distance = titleDistance(id, side, ticks);
	const middle = project(side.at(1), camera);
	// Turned with the edge, the text's baseline lies below its middle along
	// its own slope, not straight down the screen.
	const turn = side.angle * RADIANS_PER_DEGREE;
	return {
		x:
			middle.x +
			side.outward.x * distance -
			Math.sin(turn) * MIDDLE_TO_BASELINE_PX,
		y:
			middle.y +
			side.outward.y * distance +
			Math.cos(turn) * MIDDLE_TO_BASELINE_PX,
		anchor: "middle",
		angle: side.angle,
	};
}

/** Lines whose lowest effort is lower paint first, then those starting
 * farther back. */
function linesInPaintOrder(
	lines: readonly (readonly [ScenePoint, ...ScenePoint[]])[],
): (readonly ScenePoint[])[] {
	const start = (line: readonly [ScenePoint, ...ScenePoint[]]) => line[0];
	return [...lines].sort(
		(a, b) =>
			start(a).point.benchmark.effortOrder -
				start(b).point.benchmark.effortOrder ||
			start(a).at.depth - start(b).at.depth,
	);
}

/** Joins one line's efforts in order, low to high. */
function effortSteps(line: readonly ScenePoint[]): EffortStep[] {
	return line.slice(1).map((end, i) => {
		const start = line[i];
		return {
			key: pointKey(end.point),
			family: end.point.benchmark.family,
			pricing: end.pricing,
			x1: start.at.x,
			y1: start.at.y,
			x2: end.at.x,
			y2: end.at.y,
			worthWeighing: start.worthWeighing && end.worthWeighing,
		};
	});
}
