import { describe, expect, it } from "vite-plus/test";
import type { PlanId } from "#/domain/model";
import type { TimedPoint } from "#/domain/tradeoffs";
import type { ValuePoint } from "#/domain/value";
import type { PricingStyle, Series } from "#/lib/series";
import { timedSeries } from "#/lib/series";
import { VIEW_PRESETS } from "./projection";
import { tradeoffScene, tradeoffViewport } from "./tradeoffScene";

function point(
	series: string,
	effortOrder: number,
	[cost, seconds, score]: [number, number, number],
): TimedPoint {
	// SAFETY: the scene reads only the line, the effort and the three measures.
	return {
		lineKey: series,
		benchmark: {
			id: `${series}-${effortOrder}`,
			effortOrder,
			secondsPerTask: seconds,
			family: series.split("@")[0],
		},
		costPerTaskUsd: cost,
		secondsPerTask: seconds,
		score,
	} as unknown as TimedPoint;
}

const low = point("opus@api", 1, [0.05, 120, 30]);
const high = point("opus@api", 2, [0.4, 900, 48]);
const cheap = point("haiku@api", 1, [0.01, 60, 20]);
// Pricier, slower and weaker than `low`.
const beaten = point("haiku@api", 2, [0.1, 300, 25]);
const POINTS = [high, beaten, low, cheap] as const;

/** An API line through `points`, lowest effort first. */
function line(...points: [TimedPoint, ...TimedPoint[]]): Series<TimedPoint> {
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
			isApi: true,
			marker: "circle",
			lineWidth: 1.25,
		},
	};
}

const SERIES = [line(low, high), line(cheap, beaten)] as const;

const VIEWPORT = tradeoffViewport(760);

describe("timedSeries", () => {
	const style = (
		marker: PricingStyle["marker"],
		label: string,
	): PricingStyle => ({
		id: label as PlanId,
		label,
		isApi: false,
		marker,
		lineWidth: 2,
	});

	it("keeps each line's own style when an earlier line has no timed points", () => {
		const untimedPoint = (series: string, effortOrder: number): ValuePoint => {
			const timed = point(series, effortOrder, [0.2, 100, 40]);
			return {
				...timed,
				benchmark: { ...timed.benchmark, secondsPerTask: null },
			};
		};
		const untimed: Series = {
			...line(low, high),
			id: "sonnet@plan",
			points: [untimedPoint("sonnet@plan", 1), untimedPoint("sonnet@plan", 2)],
			pricing: style("cross", "Untimed plan"),
		};
		const squares = {
			...line(low, high),
			pricing: style("square", "Square plan"),
		};
		const diamonds = {
			...line(cheap, beaten),
			pricing: style("diamond", "Diamond plan"),
		};

		const timed = timedSeries([untimed, squares, diamonds]);
		expect(timed.map((s) => s.id)).toEqual(["opus@api", "haiku@api"]);
		const [first, ...rest] = timed;
		const scene = tradeoffScene(
			[first, ...rest],
			VIEW_PRESETS.perspective,
			VIEWPORT,
		);

		const labelsOf = (family: TimedPoint["benchmark"]["family"]) =>
			new Set(
				scene.points
					.filter((p) => p.point.benchmark.family === family)
					.map((p) => p.pricing.label),
			);
		expect(labelsOf(low.benchmark.family)).toEqual(new Set(["Square plan"]));
		expect(labelsOf(cheap.benchmark.family)).toEqual(new Set(["Diamond plan"]));
		const steps = new Map(scene.efforts.map((e) => [e.family, e.pricing]));
		expect(steps.get(low.benchmark.family)).toMatchObject({ marker: "square" });
		expect(steps.get(cheap.benchmark.family)).toMatchObject({
			marker: "diamond",
		});
	});
});

describe("tradeoffViewport", () => {
	it("keeps the plot between its shortest and tallest height", () => {
		expect(tradeoffViewport(320).height).toBe(300);
		expect(tradeoffViewport(800).height).toBe(496);
		expect(tradeoffViewport(1200).height).toBe(620);
	});

	it("keeps a column for the model names on wide plots only", () => {
		expect(tradeoffViewport(1200).padding.right).toBe(180);
		expect(tradeoffViewport(390).padding.right).toBeLessThan(180);
	});
});

describe("tradeoffScene", () => {
	const scene = tradeoffScene(SERIES, VIEW_PRESETS.perspective, VIEWPORT);

	it("lists the points from back to front", () => {
		const depths = scene.points.map((p) => p.at.depth);
		expect(depths).toEqual([...depths].sort((a, b) => a - b));
		expect(scene.points).toHaveLength(POINTS.length);
	});

	it("fades a point another beats on cost, time and score", () => {
		const fading = scene.points.filter((p) => !p.worthWeighing);
		expect(fading.map((p) => p.point)).toEqual([beaten]);
		expect(scene.points.filter((p) => p.worthWeighing)).toHaveLength(3);
	});

	it("keys each gridline by its axis tick, whatever the angle", () => {
		const free = point("haiku@api", 3, [0, 30, 15]);
		const keys = (angles: typeof VIEW_PRESETS.perspective) => {
			const lines = [line(low, high), line(cheap, beaten, free)] as const;
			const s = tradeoffScene(lines, angles, VIEWPORT);
			return [s.floorGrid.map((l) => l.key), s.wallGrid.map((l) => l.key)];
		};
		const [floor, wall] = keys(VIEW_PRESETS.perspective);
		expect(new Set(floor).size).toBe(floor.length);
		expect(new Set(wall).size).toBe(wall.length);
		expect(floor.every(Boolean)).toBe(true);
		const turned = { ...VIEW_PRESETS.perspective, yaw: -20 };
		expect(keys(turned)).toEqual([floor, wall]);
	});

	it("drops each point's line straight down to the floor below it", () => {
		const raised = scene.points.find((p) => p.point === high);
		expect(raised?.floor.y).toBeGreaterThan(raised?.at.y ?? Infinity);
	});

	it("joins each model's efforts in order and fades a step to a beaten one", () => {
		expect(scene.efforts.map((e) => [e.family, e.worthWeighing])).toEqual(
			expect.arrayContaining([
				["opus", true],
				["haiku", false],
			]),
		);
		expect(scene.efforts).toHaveLength(2);
		const step = scene.efforts.find((e) => e.family === "opus");
		const lowAt = scene.points.find((p) => p.point === low)?.at;
		expect([step?.x1, step?.y1]).toEqual([lowAt?.x, lowAt?.y]);
	});

	it("ties each model's label to its rightmost point", () => {
		const ends = new Map(scene.modelEnds.map((e) => [e.family, e.at]));
		expect(ends.size).toBe(2);
		for (const p of scene.points) {
			const end = ends.get(p.point.benchmark.family);
			expect(end?.x).toBeGreaterThanOrEqual(p.at.x);
		}
	});

	it("labels all three axes from the default angle", () => {
		expect(Object.keys(scene.axisTitles).sort()).toEqual([
			"cost",
			"minutes",
			"score",
		]);
		expect(scene.tickLabels.map((t) => t.text)).toContain("$0.01");
	});

	it("hides the labels of an axis seen end-on", () => {
		const side = tradeoffScene(SERIES, VIEW_PRESETS["cost-score"], VIEWPORT);
		expect(Object.keys(side.axisTitles).sort()).toEqual(["cost", "score"]);
		expect(side.tickLabels.some((t) => t.key.startsWith("minutes-"))).toBe(
			false,
		);
	});

	it.each(Object.entries(VIEW_PRESETS))(
		"keeps every point inside the plot at the %s view",
		(_, angles) => {
			// The priciest, slowest and smartest point sits over the far corner.
			const { points } = tradeoffScene(SERIES, angles, VIEWPORT);
			const { width, height, padding } = VIEWPORT;
			const eps = 1e-6;
			for (const { at } of points) {
				expect(at.x).toBeGreaterThanOrEqual(padding.left - eps);
				expect(at.x).toBeLessThanOrEqual(width - padding.right + eps);
				expect(at.y).toBeGreaterThanOrEqual(padding.top - eps);
				expect(at.y).toBeLessThanOrEqual(height - padding.bottom + eps);
			}
		},
	);
});
