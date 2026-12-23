import { scaleLinear } from "d3-scale";
import type { NonEmptyReadonlyArray } from "effect/Array";
import { linePoints, type ValuePoint } from "#/domain/value";
import type { Series } from "#/lib/series";
import { textWidth } from "./axisLabels";
import {
	type AxisScale,
	type CostAxis,
	type CostScore,
	costAxis,
} from "./geometry";

/**
 * What the value chart plots on one cost scale. A log axis shows every
 * point. A linear one runs from $0 past the plan lines' priciest point,
 * rounded up to a tick, so the plan lines spread across the plot; API lines
 * that run past it are cut at the plot's edge. With no plan line drawn it
 * takes in every point.
 */
export type OnScale = {
	cost: CostAxis;
	/** Every point, plotted or not: the score axis and the Pareto frontier
	 * span them all. */
	points: NonEmptyReadonlyArray<ValuePoint>;
	/** Each series with only its points on the scale; one with none left is
	 * not drawn. */
	series: NonEmptyReadonlyArray<Series>;
	/** The line of each series the edge cuts, by series id: the runs of it on
	 * the scale, each ending where it crosses the edge. */
	cutLines: ReadonlyMap<string, readonly (readonly CostScore[])[]>;
	/** Some point lies past the edge. */
	offScale: boolean;
};

export function onScale(
	series: NonEmptyReadonlyArray<Series>,
	scale: AxisScale,
): OnScale {
	const points = linePoints(series);
	const cost = scale === "log" ? costAxis(points, "log") : linearAxis(points);
	const edge = cost.domain[1];
	const offScale = points.some((p) => p.costPerTaskUsd > edge);
	const lines = offScale
		? cutAt(series, edge)
		: { series, cutLines: new Map() };
	return { cost, points, offScale, ...lines };
}

/** Each series cut down to its points at or below `edge`. */
function cutAt(
	series: NonEmptyReadonlyArray<Series>,
	edge: number,
): Pick<OnScale, "series" | "cutLines"> {
	const cutLines = new Map<string, CostScore[][]>();
	const shown = series.flatMap((s): Series[] => {
		const [first, ...rest] = s.points.filter((p) => isOnScale(p, edge));
		if (!first) return [];
		if (rest.length + 1 === s.points.length) return [s];
		cutLines.set(s.id, runsWithin(s.points, edge));
		return [{ ...s, points: [first, ...rest] }];
	});
	const [head, ...tail] = shown;
	// The axis always takes in the plan lines' points, or every point.
	if (!head) throw new Error("The cost axis cut every line");
	return { series: [head, ...tail], cutLines };
}

/** A linear axis fitted to the plan lines' points, or to all with none. */
function linearAxis(points: readonly ValuePoint[]): CostAxis {
	const plans = points.filter((p) => p.pricing.kind === "plan");
	const fitted = costAxis(plans.length > 0 ? plans : points, "linear");
	const rounded = scaleLinear().domain(fitted.domain).nice().domain();
	return { scale: "linear", domain: [0, Math.max(...rounded)] };
}

/**
 * The parts of the line through `points` that stay at or below `maxCost`,
 * in order. A part that leaves or re-enters the scale ends or starts where
 * it crosses `maxCost`.
 */
export function runsWithin(
	points: readonly CostScore[],
	maxCost: number,
): CostScore[][] {
	function within(p: CostScore) {
		return isOnScale(p, maxCost);
	}
	const traced = points.flatMap((point, i): (CostScore | null)[] => {
		const prev: CostScore | undefined = points[i - 1];
		const edge =
			prev !== undefined && within(prev) !== within(point)
				? [crossing(prev, point, maxCost)]
				: [];
		return [...edge, within(point) ? point : null];
	});
	return splitAtGaps(traced);
}

/** The runs of points between the gaps (nulls) in `traced`. */
function splitAtGaps(traced: readonly (CostScore | null)[]): CostScore[][] {
	const runs: CostScore[][] = [[]];
	for (const point of traced) {
		if (point) runs.at(-1)?.push(point);
		else runs.push([]);
	}
	return runs.filter((run) => run.length > 0);
}

/** Where the segment from `a` to `b`, one each side of `cost`, crosses it. */
function crossing(a: CostScore, b: CostScore, cost: number): CostScore {
	const t = (cost - a.costPerTaskUsd) / (b.costPerTaskUsd - a.costPerTaskUsd);
	return { costPerTaskUsd: cost, score: a.score + t * (b.score - a.score) };
}

function isOnScale(point: CostScore, edge: number) {
	return point.costPerTaskUsd <= edge;
}

export const SHORTEST_NOTE = "API off scale →";
/** The note that API lines run past the plot's edge, longest first. */
const OFF_SCALE_NOTES = [
	"API prices continue off scale →",
	"API prices off scale →",
	SHORTEST_NOTE,
] as const;
/** Least clear space between the note and the score axis's title. */
const NOTE_GAP_PX = 16;

/** The longest note that fits in `room` px of the row it shares with the
 * score axis's title. */
export function offScaleNote(room: number) {
	return OFF_SCALE_NOTES.find((note) => textWidth(note) + NOTE_GAP_PX <= room);
}
