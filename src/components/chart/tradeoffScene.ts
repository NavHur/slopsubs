import * as Arr from "effect/Array";
import type { FamilyId } from "#/domain/model";
import { type TimedPoint, tradeoffFrontier } from "#/domain/tradeoffs";
import { linePoints } from "#/domain/value";
import type { PricingStyle, Series } from "#/lib/series";
import type { FloorAxisId } from "./floorAxes";
import { pointKey } from "./focusState";
import { LABEL_COLUMN_PX, type ModelNaming } from "./geometry";
import {
	type AxisId,
	FRAME_ANCHORS,
	type PlotSpace,
	plotSpace,
} from "./plotSpace";
import {
	type Angles,
	type Camera,
	type Projected,
	project,
	type Vec3,
	type Viewport,
} from "./projection";
import type { Point } from "./rects";
import {
	type AxisStand,
	type AxisTitle,
	axisLabelling,
	axisStand,
	fitWithTitles,
	type TickLabel,
} from "./sceneLabels";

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

/** Marker radius of an option worth weighing, a beaten one, and the one
 * whose details show (px). */
export const MARKER_RADIUS_PX = { worth: 5, beaten: 4, active: 7 };

export type Segment = { x1: number; y1: number; x2: number; y2: number };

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

type SeriesLines = readonly [Series<TimedPoint>, ...Series<TimedPoint>[]];

export function tradeoffScene(
	series: SeriesLines,
	angles: Angles,
	viewport: Viewport,
): TradeoffScene {
	const points = linePoints(series);
	const space = plotSpace(points);
	const placements = placementsIn(series, space);
	const stand = axisStand(angles);
	const positions = placements.flat().map((p) => p.position);
	const camera = sceneCamera(angles, stand, positions, viewport, space.ticks);
	const frontier = tradeoffFrontier(points);
	const lines = placements.map((line) =>
		Arr.map(line, (p) => scenePoint(p, camera, frontier.has(p.point))),
	);
	return {
		...sceneGrid(stand, space.ticks, camera),
		axes: sceneAxes(stand, camera),
		...axisLabelling(stand, space.ticks, camera),
		efforts: linesInPaintOrder(lines).flatMap(effortSteps),
		points: pointsInPaintOrder(lines),
	};
}

function pointsInPaintOrder(
	lines: readonly (readonly ScenePoint[])[],
): ScenePoint[] {
	const points = lines.flat();
	points.sort((a, b) => a.at.depth - b.at.depth);
	return points;
}

/** Each option in the cube, line by line. */
function placementsIn(series: SeriesLines, space: PlotSpace) {
	return series.map((s) =>
		Arr.map(s.points, (point) => ({
			point,
			pricing: s.pricing,
			position: space.position(point),
		})),
	);
}

type Placement = ReturnType<typeof placementsIn>[number][number];

function scenePoint(
	{ point, pricing, position: [x, y, z] }: Placement,
	camera: Camera,
	worthWeighing: boolean,
): ScenePoint {
	return {
		point,
		pricing,
		at: project([x, y, z], camera),
		floor: project([x, y, 0], camera),
		worthWeighing,
	};
}

/** The camera fitting the frame, the points and the floor titles. */
function sceneCamera(
	angles: Angles,
	{ sides, scoreTop }: AxisStand,
	positions: readonly Vec3[],
	viewport: Viewport,
	ticks: PlotSpace["ticks"],
): Camera {
	const oppositeTop: Vec3 = [scoreTop[0], -scoreTop[1], scoreTop[2]];
	// The points too: a high one over the far corner rises above the frame.
	const anchors = [...FRAME_ANCHORS, scoreTop, oppositeTop, ...positions];
	return fitWithTitles(angles, anchors, viewport, sides, ticks);
}

function sceneGrid(
	{ scoreBase }: AxisStand,
	spaceTicks: PlotSpace["ticks"],
	camera: Camera,
): Pick<TradeoffScene, "floorGrid" | "wallGrid"> {
	const ticks = axisTicks(spaceTicks);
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
	};
}

function sceneAxes(
	{ sides, scoreBase, scoreTop }: AxisStand,
	camera: Camera,
): TradeoffScene["axes"] {
	function floorAxis(id: FloorAxisId) {
		return segment(sides[id].at(0), sides[id].at(2), camera);
	}
	return {
		minutes: floorAxis("minutes"),
		cost: floorAxis("cost"),
		score: segment(scoreBase, scoreTop, camera),
	};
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

function gridTick(
	id: AxisId,
	t: PlotSpace["ticks"][AxisId][number],
	offset: number,
): GridTick {
	return { key: `${id}-${t.value}`, at: offset + t.at };
}

/** Each tick's coordinate on its own axis, in plot units. */
function axisTicks(ticks: PlotSpace["ticks"]) {
	return {
		minutes: ticks.minutes.map((t) => gridTick("minutes", t, -1)),
		cost: ticks.cost.map((t) => gridTick("cost", t, -1)),
		score: ticks.score.map((t) => gridTick("score", t, 0)),
	} satisfies Record<AxisId, GridTick[]>;
}

/** Lines whose lowest effort is lower paint first, then those starting
 * farther back. */
function linesInPaintOrder(
	lines: readonly (readonly [ScenePoint, ...ScenePoint[]])[],
): (readonly ScenePoint[])[] {
	function start(line: readonly [ScenePoint, ...ScenePoint[]]) {
		return line[0];
	}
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
