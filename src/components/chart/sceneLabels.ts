import { formatUsd } from "#/lib/format";
import { textWidth, TICK_LABEL_HEIGHT_PX } from "./axisLabels";
import {
	type FloorAxisId,
	type FloorAxisSide,
	floorAxisSide,
	type ScreenVector,
} from "./floorAxes";
import {
	AXES,
	AXIS_IDS,
	type AxisId,
	FRAME_ANCHORS,
	type PlotSpace,
} from "./plotSpace";
import {
	type Angles,
	type Camera,
	fitCamera,
	project,
	projectedLength,
	RADIANS_PER_DEGREE,
	unitCamera,
	type Vec3,
	type Viewport,
} from "./projection";
import type { Point } from "./rects";

type Ticks = PlotSpace["ticks"];

/** What each floor axis's title says. */
export const FLOOR_TITLE = {
	minutes: "Time per task (min)",
	cost: "Cost per task (log)",
} satisfies Record<FloorAxisId, string>;

export type TickLabel = Point & {
	key: string;
	text: string;
	anchor: "middle" | "end";
};

/** An axis's title: its baseline's anchor point, and the angle in degrees it
 * is turned by about that point to run along its axis. */
export type AxisTitle = Point & { anchor: "start" | "middle"; angle: number };

/** Where the axes stand at one camera angle: each floor axis along its edge,
 * and the score axis up the leftmost corner. */
export type AxisStand = {
	sides: Record<FloorAxisId, FloorAxisSide>;
	scoreBase: Vec3;
	scoreTop: Vec3;
};

export function axisStand(angles: Angles): AxisStand {
	const sides = {
		minutes: floorAxisSide("minutes", angles),
		cost: floorAxisSide("cost", angles),
	};
	const scoreBase = leftCorner(angles);
	const scoreTop: Vec3 = [scoreBase[0], scoreBase[1], AXES.score[1][2]];
	return { sides, scoreBase, scoreTop };
}

function leftCorner(angles: Angles): Vec3 {
	const camera = unitCamera(angles);
	let [left] = FRAME_ANCHORS;
	for (const corner of FRAME_ANCHORS.filter((p) => p[2] === 0)) {
		if (project(corner, camera).x < project(left, camera).x) left = corner;
	}
	return left;
}

const TICK_TEXT = {
	minutes: String,
	cost: formatUsd,
	score: String,
} satisfies Record<AxisId, (value: number) => string>;

/** How a score tick's label stands off the axis, to its left (px). */
const SCORE_TICK_OFFSET = { dx: -9, dy: 5 };
/** Gap between a floor axis and its tick labels, and between those and the
 * axis's title (px). */
const TICK_GAP_PX = 7;
const TITLE_GAP_PX = 6;
/** Drop from a 14px label's middle to its baseline (px). */
const MIDDLE_TO_BASELINE_PX = 5;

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

/** Room between two tick labels of a floor axis (px). */
const TICK_CLEARANCE_PX = 4;

function isClear(a: TickLabel, b: TickLabel): boolean {
	const width = (textWidth(a.text) + textWidth(b.text)) / 2;
	return (
		Math.abs(a.x - b.x) >= width + TICK_CLEARANCE_PX ||
		Math.abs(a.y - b.y) >= TICK_LABEL_HEIGHT_PX
	);
}

/** Every nth label, for the smallest n that keeps each clear of the next: a
 * phone's cube has no room for them all. */
function spacedOut(labels: readonly TickLabel[]): TickLabel[] {
	for (let stride = 1; stride < labels.length; stride++) {
		const kept = labels.filter((_, i) => i % stride === 0);
		if (kept.slice(1).every((label, i) => isClear(kept[i], label))) return kept;
	}
	return labels.slice(0, 1);
}

/** Each tick's label, centred just off the axis's edge, outward. */
function floorTickLabels(
	id: FloorAxisId,
	side: FloorAxisSide,
	ticks: Ticks,
	camera: Camera,
): TickLabel[] {
	const labels = ticks[id].map((tick): TickLabel => {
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
	return spacedOut(labels);
}

/** Room the score axis's tick labels and title take to its left. */
function scoreLabelRoom(ticks: Ticks): number {
	return (
		widestTickLabel("score", ticks) -
		SCORE_TICK_OFFSET.dx +
		TITLE_GAP_PX +
		TICK_LABEL_HEIGHT_PX
	);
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

/** A floor title's turned box: its centre, and how far it spans each way. */
function titleBox(
	id: FloorAxisId,
	side: FloorAxisSide,
	ticks: Ticks,
	camera: Camera,
) {
	const extent = titleDistance(id, side, ticks) + TICK_LABEL_HEIGHT_PX / 2;
	const middle = project(side.at(1), camera);
	// The title is centred on the edge and turned with it, so half its
	// length runs along the slope.
	const turn = side.angle * RADIANS_PER_DEGREE;
	const half = textWidth(FLOOR_TITLE[id]) / 2;
	return {
		x: middle.x + side.outward.x * extent,
		y: middle.y + side.outward.y * extent,
		alongX: Math.abs(Math.cos(turn)) * half,
		alongY: Math.abs(Math.sin(turn)) * half,
	};
}

/** Room the labels need past the cube's outermost anchors, measured on
 * `camera`: the score axis's stand left of them all, and each floor title's
 * turned box overhangs them. */
function titleOverhang(
	sides: AxisStand["sides"],
	ticks: Ticks,
	camera: Camera,
	anchors: readonly Vec3[],
): Viewport["padding"] {
	const screen = anchors.map((anchor) => project(anchor, camera));
	const left = Math.min(...screen.map((p) => p.x));
	const right = Math.max(...screen.map((p) => p.x));
	const bottom = Math.max(...screen.map((p) => p.y));
	const boxes = (["minutes", "cost"] as const).map((id) =>
		titleBox(id, sides[id], ticks, camera),
	);
	return {
		top: 0,
		left: Math.max(
			scoreLabelRoom(ticks),
			...boxes.map((b) => left - (b.x - b.alongX)),
		),
		right: Math.max(0, ...boxes.map((b) => b.x + b.alongX - right)),
		bottom: Math.max(0, ...boxes.map((b) => b.y + b.alongY - bottom)),
	};
}

/** Passes of refitting: each shrink of the cube nudges how far the titles
 * overhang it, so the padding is re-measured against the latest camera. */
const TITLE_FIT_PASSES = 4;

/** The camera refitted until the floor titles stay inside the viewport. */
export function fitWithTitles(
	angles: Angles,
	anchors: readonly Vec3[],
	viewport: Viewport,
	sides: AxisStand["sides"],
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

/** An axis drawn shorter than this is seen nearly end-on, where its labels
 * would pile onto each other, so they hide. */
export const MIN_LABELLED_AXIS_PX = 60;

function isLabelled(id: AxisId, camera: Camera): boolean {
	const [start, end] = AXES[id];
	return projectedLength(start, end, camera) >= MIN_LABELLED_AXIS_PX;
}

/** Each labelled axis's tick labels and title. */
export type AxisLabelling = {
	tickLabels: TickLabel[];
	axisTitles: Partial<Record<AxisId, AxisTitle>>;
};

/** The tick labels and titles of the axes not seen end-on. */
export function axisLabelling(
	{ sides, scoreBase, scoreTop }: AxisStand,
	ticks: Ticks,
	camera: Camera,
): AxisLabelling {
	const labelled = AXIS_IDS.filter((id) => isLabelled(id, camera));
	return {
		tickLabels: labelled.flatMap((id) =>
			id === "score"
				? scoreTickLabels(ticks, camera, scoreBase)
				: floorTickLabels(id, sides[id], ticks, camera),
		),
		axisTitles: Object.fromEntries(
			labelled.map((id) => [
				id,
				id === "score"
					? scoreTitle(ticks, camera, scoreBase, scoreTop)
					: floorTitle(id, sides[id], ticks, camera),
			]),
		),
	};
}
