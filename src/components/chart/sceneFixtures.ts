import { leaderboards } from "#/data";
import { familyId } from "#/domain/test-ids";
import type { TimedPoint } from "#/domain/tradeoffs";
import { requireValue } from "#/lib/requireValue";
import type { Series } from "#/lib/series";
import { tradeoffViewport } from "./tradeoffScene";

const model = requireValue(leaderboards.intelligence.models[0], "model");

export function point(
	series: string,
	effortOrder: number,
	[cost, seconds, score]: [number, number, number],
): TimedPoint {
	return {
		lineKey: series,
		benchmark: {
			...model,
			id: `${series}-${effortOrder}`,
			effortOrder,
			secondsPerTask: seconds,
			costPerTaskUsd: cost,
			score,
			family: familyId(series.split("@")[0]),
		},
		pricing: { kind: "api" },
		costPerTaskUsd: cost,
		secondsPerTask: seconds,
		score,
	};
}

export const low = point("opus@api", 1, [0.05, 120, 30]);
export const high = point("opus@api", 2, [0.4, 900, 48]);
export const cheap = point("haiku@api", 1, [0.01, 60, 20]);
// Pricier, slower and weaker than `low`.
export const beaten = point("haiku@api", 2, [0.1, 300, 25]);
export const POINTS = [high, beaten, low, cheap] as const;

/** An API line through `points`, lowest effort first. */
export function line(
	...points: [TimedPoint, ...TimedPoint[]]
): Series<TimedPoint> {
	const family = points[0].benchmark.family;
	return {
		id: points[0].lineKey,
		points,
		label: family,
		modelId: family,
		color: "red",
		pricing: {
			id: "api",
			label: "API",
			footing: "api",
			marker: "circle",
			lineWidth: 1.25,
		},
	};
}

export const SERIES = [line(low, high), line(cheap, beaten)] as const;

export const VIEWPORT = tradeoffViewport(760, "tags");

/** A line of the `i`th model at `cost`, through every time and score. */
function lineAtCost(cost: number, i: number): Series<TimedPoint> {
	const [first, ...rest] = [60, 600, 1500, 3000].flatMap((seconds, j) =>
		[0, 20, 40, 60, 80].map((score, k) =>
			point(`m${i}@api`, j * 5 + k, [cost, seconds, score]),
		),
	);
	if (!first) throw new Error("a line needs a point");
	return line(first, ...rest);
}

// Points through the whole cube, its corners included.
export const GRID = [
	lineAtCost(0.01, 0),
	lineAtCost(0.1, 1),
	lineAtCost(1, 2),
	lineAtCost(10, 3),
] as const;
