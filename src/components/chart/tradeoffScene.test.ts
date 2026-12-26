import { describe, expect, it } from "vite-plus/test";
import { planId } from "#/domain/test-ids";
import type { TimedPoint } from "#/domain/tradeoffs";
import type { PricingStyle } from "#/lib/series";
import { LABEL_COLUMN_PX } from "./geometry";
import { VIEW_PRESETS } from "./projection";
import {
	beaten,
	cheap,
	high,
	line,
	low,
	point,
	POINTS,
	SERIES,
	VIEWPORT,
} from "./sceneFixtures";
import { tradeoffScene, tradeoffViewport } from "./tradeoffScene";

function style(marker: PricingStyle["marker"], label: string): PricingStyle {
	return {
		id: planId(label),
		label,
		footing: "plan",
		marker,
		lineWidth: 2,
	};
}
/** The pricing labels on `family`'s points. */
function labelsOf(
	scene: ReturnType<typeof tradeoffScene>,
	family: TimedPoint["benchmark"]["family"],
) {
	return new Set(
		scene.points
			.filter((p) => p.point.benchmark.family === family)
			.map((p) => p.pricing.label),
	);
}

describe("tradeoffScene pricing", () => {
	it("draws each point and effort step in its own line's style", () => {
		const squares = {
			...line(low, high),
			pricing: style("square", "Square plan"),
		};
		const diamonds = {
			...line(cheap, beaten),
			pricing: style("diamond", "Diamond plan"),
		};
		const scene = tradeoffScene(
			[squares, diamonds],
			VIEW_PRESETS.perspective,
			VIEWPORT,
		);

		expect(labelsOf(scene, low.benchmark.family)).toEqual(
			new Set(["Square plan"]),
		);
		expect(labelsOf(scene, cheap.benchmark.family)).toEqual(
			new Set(["Diamond plan"]),
		);
		const steps = new Map(scene.efforts.map((e) => [e.family, e.pricing]));
		expect(steps.get(low.benchmark.family)).toMatchObject({ marker: "square" });
		expect(steps.get(cheap.benchmark.family)).toMatchObject({
			marker: "diamond",
		});
	});
});

describe("tradeoffViewport", () => {
	it("keeps the plot between its shortest and tallest height", () => {
		expect(tradeoffViewport(320, "legend").height).toBe(300);
		expect(tradeoffViewport(800, "tags").height).toBe(496);
		expect(tradeoffViewport(1200, "tags").height).toBe(620);
	});

	it("keeps a column for the model tags only while they show", () => {
		expect(tradeoffViewport(1200, "tags").padding.right).toBe(LABEL_COLUMN_PX);
		expect(tradeoffViewport(1200, "legend").padding.right).toBeLessThan(
			LABEL_COLUMN_PX,
		);
	});
});

const scene = tradeoffScene(SERIES, VIEW_PRESETS.perspective, VIEWPORT);

describe("tradeoffScene points", () => {
	it("lists the points from back to front", () => {
		const depths = scene.points.map((p) => p.at.depth);
		expect(depths).toEqual(depths.toSorted((a, b) => a - b));
		expect(scene.points).toHaveLength(POINTS.length);
	});

	it("fades a point another beats on cost, time and score", () => {
		const fading = scene.points.filter((p) => !p.worthWeighing);
		expect(fading.map((p) => p.point)).toEqual([beaten]);
		expect(scene.points.filter((p) => p.worthWeighing)).toHaveLength(3);
	});

	it("keeps both ends of the rotated score wall in view", () => {
		const { wallGrid } = tradeoffScene(
			[line(point("opus@api", 1, [1, 600, 60]))],
			{ yaw: -135, pitch: 35 },
			tradeoffViewport(1440, "tags"),
		);
		expect(wallGrid.some((tick) => tick.key === "score-60")).toBe(true);
		for (const { y1, y2 } of wallGrid) {
			expect(Math.min(y1, y2)).toBeGreaterThanOrEqual(0);
		}
	});

	it("keys each gridline by its axis tick, whatever the angle", () => {
		const free = point("haiku@api", 3, [0, 30, 15]);
		function keys(angles: typeof VIEW_PRESETS.perspective) {
			const lines = [line(low, high), line(cheap, beaten, free)] as const;
			const s = tradeoffScene(lines, angles, VIEWPORT);
			return [s.floorGrid.map((l) => l.key), s.wallGrid.map((l) => l.key)];
		}
		const [floor, wall] = keys(VIEW_PRESETS.perspective);
		expect(new Set(floor).size).toBe(floor.length);
		expect(new Set(wall).size).toBe(wall.length);
		expect(floor.every(Boolean)).toBe(true);
		const turned = { ...VIEW_PRESETS.perspective, yaw: -20 };
		expect(keys(turned)).toEqual([floor, wall]);
	});
});

describe("tradeoffScene lines and grid", () => {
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
});

describe("tradeoffScene axes and framing", () => {
	it("labels all three axes from the default angle", () => {
		expect(Object.keys(scene.axisTitles).toSorted()).toEqual([
			"cost",
			"minutes",
			"score",
		]);
		expect(scene.tickLabels.map((t) => t.text)).toContain("$0.01");
	});

	it("hides the labels of an axis seen end-on", () => {
		const side = tradeoffScene(SERIES, VIEW_PRESETS["cost-score"], VIEWPORT);
		expect(Object.keys(side.axisTitles).toSorted()).toEqual(["cost", "score"]);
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
