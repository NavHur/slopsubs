import { describe, expect, it } from "vite-plus/test";
import { leaderboards, plans } from "#/data";
import type { ValueLine, ValuePoint } from "#/domain/value";
import { buildSeries, type Series } from "#/lib/series";
import { offScaleNote, onScale, runsWithin } from "./onScale";

const [plan] = plans;
const families = [
	...new Set(leaderboards.intelligence.models.map((m) => m.family)),
];

/** A point of the nth fixture family, on its API line or on `plan`'s. */
function at(
	n: number,
	pricing: "api" | "plan",
	[costPerTaskUsd, score]: [number, number],
): ValuePoint {
	const model = leaderboards.intelligence.models.find(
		(m) => m.family === families[n],
	);
	if (!model || !plan) throw new Error("fixture needs a model and a plan");
	return {
		lineKey: `${model.family}@${pricing === "api" ? "api" : plan.id}`,
		score,
		costPerTaskUsd,
		benchmark: {
			...model,
			id: `${model.id}-${costPerTaskUsd}`,
			score,
			costPerTaskUsd,
		},
		pricing:
			pricing === "api"
				? { kind: "api" }
				: {
						kind: "plan",
						plan,
						allowance: {
							apiUsd: 50,
							capApiUsd: 100,
							basis: "estimated",
							source: "estimate",
							by: "Theo",
							share: 0.5,
							fillsFaster: null,
						},
						valueMultiple: 30,
					},
	};
}

function lineOf(...points: [ValuePoint, ...ValuePoint[]]): ValueLine {
	return {
		key: points[0].lineKey,
		family: points[0].benchmark.family,
		pricing: points[0].pricing,
		points,
	};
}

function seriesOf(...lines: ValueLine[]): [Series, ...Series[]] {
	const [first, ...rest] = buildSeries(lines);
	if (!first) throw new Error("needs a line");
	return [first, ...rest];
}

const planLine = lineOf(at(0, "plan", [0.05, 30]), at(0, "plan", [0.8, 60]));
// Its middle effort is pricier than its highest, as some API lines are.
const apiLine = lineOf(
	at(0, "api", [0.4, 35]),
	at(0, "api", [25, 62]),
	at(0, "api", [0.6, 50]),
);
const farApiLine = lineOf(at(1, "api", [3, 40]), at(1, "api", [9, 55]));

describe("onScale, linear", () => {
	const series = seriesOf(planLine, apiLine, farApiLine);
	const view = onScale(series, "linear");

	it("fits the cost axis to the plan lines, up to a round tick", () => {
		expect(view.cost.domain).toEqual([0, 0.9]);
	});

	it("keeps only the points on the scale, and drops a line with none", () => {
		const costs = view.series.map((s) => s.points.map((p) => p.costPerTaskUsd));
		expect(costs).toEqual([
			[0.05, 0.8],
			[0.4, 0.6],
		]);
		expect(view.offScale).toBe(true);
		expect(view.points).toHaveLength(7);
	});

	it("draws a cut line out to the edge and back from it", () => {
		const [, api] = view.series;
		const runs = view.cutLines.get(api?.id ?? "");
		expect(runs?.map((run) => run.map((p) => p.costPerTaskUsd))).toEqual([
			[0.4, 0.9],
			[0.9, 0.6],
		]);
		expect(view.cutLines.has(series[0].id)).toBe(false);
	});

	it("fits every point when no plan line is drawn", () => {
		const apiOnly = onScale(seriesOf(apiLine, farApiLine), "linear");
		expect(apiOnly.cost.domain).toEqual([0, 28]);
		expect(apiOnly.offScale).toBe(false);
	});

	it("gives a lone plan point room to its right", () => {
		const lone = onScale(seriesOf(lineOf(at(0, "plan", [0.3, 40]))), "linear");
		expect(lone.cost.domain[1]).toBeGreaterThan(0.3);
	});
});

describe("onScale, log", () => {
	it("shows every point and keeps the lines as they are", () => {
		const series = seriesOf(planLine, apiLine, farApiLine);
		const view = onScale(series, "log");
		expect(view.series).toEqual(series);
		expect(view.offScale).toBe(false);
		expect(view.cost.domain[1]).toBeGreaterThan(25);
	});
});

function point(costPerTaskUsd: number, score: number) {
	return {
		costPerTaskUsd,
		score,
	};
}

describe("runsWithin", () => {
	it("keeps a line on the scale whole", () => {
		const line = [point(1, 10), point(2, 20)];
		expect(runsWithin(line, 2)).toEqual([line]);
	});

	it("ends a line where it crosses the edge", () => {
		expect(runsWithin([point(1, 10), point(5, 50)], 2)).toEqual([
			[point(1, 10), point(2, 20)],
		]);
	});

	it("leaves out a line wholly past the edge", () => {
		expect(runsWithin([point(3, 10), point(5, 50)], 2)).toEqual([]);
	});
});

describe("offScaleNote", () => {
	it("says it in full where there is room, and shorter where there is not", () => {
		expect(offScaleNote(600)).toBe("API prices continue past this edge");
		expect(offScaleNote(200)).toBe("API prices off scale");
		expect(offScaleNote(40)).toBeUndefined();
	});
});
