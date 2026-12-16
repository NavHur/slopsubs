import { describe, expect, it } from "vite-plus/test";
import type { PlanId } from "#/domain/model";
import type { TimedPoint } from "#/domain/tradeoffs";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { PricingStyle, Series } from "#/lib/series";
import { pointKey } from "./focusState";
import {
	TICK_LABEL_HEIGHT_PX as LABEL_HEIGHT_PX,
	TICK_LABEL_ASCENT_PX as ASCENT_PX,
	textWidth as widthOf,
} from "./geometry";
import { VIEW_PRESETS } from "./projection";
import { MARKER_RADIUS_PX } from "./TradeoffParts";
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
			footing: "api",
			marker: "circle",
			lineWidth: 1.25,
		},
	};
}

const SERIES = [line(low, high), line(cheap, beaten)] as const;

const VIEWPORT = tradeoffViewport(760, "tags");

describe("tradeoffScene pricing", () => {
	it("draws each point and effort step in its own line's style", () => {
		const style = (
			marker: PricingStyle["marker"],
			label: string,
		): PricingStyle => ({
			id: label as PlanId,
			label,
			footing: "plan",
			marker,
			lineWidth: 2,
		});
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
		expect(tradeoffViewport(320, "legend").height).toBe(300);
		expect(tradeoffViewport(800, "tags").height).toBe(496);
		expect(tradeoffViewport(1200, "tags").height).toBe(620);
	});

	it("keeps a column for the model tags only while they show", () => {
		expect(tradeoffViewport(1200, "tags").padding.right).toBe(180);
		expect(tradeoffViewport(1200, "legend").padding.right).toBeLessThan(180);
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
const GRID = [
	lineAtCost(0.01, 0),
	lineAtCost(0.1, 1),
	lineAtCost(1, 2),
	lineAtCost(10, 3),
] as const;

const MARKER_PX = MARKER_RADIUS_PX.worth;
const START_OF = { start: 0, middle: -0.5, end: -1 } as const;
const within = (value: number, from: number, to: number) =>
	value >= from - MARKER_PX && value <= to + MARKER_PX;

/** Whether a label of `width` px, anchored at its baseline's `anchor` and
 * turned by `angle` degrees, comes within a marker of `at`. */
function covers(
	label: { x: number; y: number; anchor: keyof typeof START_OF; angle: number },
	width: number,
	at: { x: number; y: number },
) {
	const start = START_OF[label.anchor] * width;
	const turn = (-label.angle * Math.PI) / 180;
	const dx = at.x - label.x;
	const dy = at.y - label.y;
	const along = dx * Math.cos(turn) - dy * Math.sin(turn);
	const down = dx * Math.sin(turn) + dy * Math.cos(turn);
	return (
		within(along, start, start + width) &&
		within(down, -ASCENT_PX, LABEL_HEIGHT_PX - ASCENT_PX)
	);
}

/** The corners of an upright tick label's box. */
function cornersOf(tick: {
	x: number;
	y: number;
	text: string;
	anchor: keyof typeof START_OF;
}) {
	const left = tick.x + START_OF[tick.anchor] * widthOf(tick.text);
	const right = left + widthOf(tick.text);
	const top = tick.y - ASCENT_PX;
	const bottom = top + LABEL_HEIGHT_PX;
	return [
		{ x: left, y: top },
		{ x: right, y: top },
		{ x: left, y: bottom },
		{ x: right, y: bottom },
	];
}

const FLOOR_TITLES = {
	minutes: "Time per task (min)",
	cost: "Cost per task (log)",
} as const;

/** The corners of a title's box, turned about its anchor. */
function titleCorners(
	id: keyof typeof FLOOR_TITLES,
	t: { x: number; y: number; anchor: keyof typeof START_OF; angle: number },
) {
	const w = widthOf(FLOOR_TITLES[id]);
	const turn = (t.angle * Math.PI) / 180;
	const start = START_OF[t.anchor] * w;
	const downs = [-ASCENT_PX, LABEL_HEIGHT_PX - ASCENT_PX];
	return [start, start + w].flatMap((a) =>
		downs.map((d) => ({
			x: t.x + a * Math.cos(turn) - d * Math.sin(turn),
			y: t.y + a * Math.sin(turn) + d * Math.cos(turn),
		})),
	);
}

function outsideViewport(
	scene: ReturnType<typeof tradeoffScene>,
	viewport: { width: number; height: number },
) {
	const floorTicks = scene.tickLabels.filter((t) => !t.key.startsWith("score"));
	const titles = Object.entries(scene.axisTitles).filter(
		([id]) => id in FLOOR_TITLES,
	) as [keyof typeof FLOOR_TITLES, (typeof scene.axisTitles)["cost"] & {}][];
	const corners = [
		...floorTicks.flatMap(cornersOf),
		...titles.flatMap(([id, t]) => titleCorners(id, t)),
	];
	return corners.filter(
		(c) =>
			c.x < -0.5 ||
			c.x > viewport.width + 0.5 ||
			c.y < -0.5 ||
			c.y > viewport.height + 0.5,
	);
}

describe("tradeoffScene labels in the viewport", () => {
	const yaws = Array.from({ length: 24 }, (_, i) => -180 + i * 15);
	const pitches = Array.from({ length: 17 }, (_, i) => -80 + i * 10);
	it.each([288, 358, 390])(
		"keeps floor tick labels and titles inside a %s px chart when dragged",
		(width) => {
			const viewport = tradeoffViewport(width, "legend");
			const misses = yaws.flatMap((yaw) =>
				pitches
					.filter(
						(pitch) =>
							outsideViewport(
								tradeoffScene(GRID, { yaw, pitch }, viewport),
								viewport,
							).length > 0,
					)
					.map((pitch) => `yaw ${yaw} pitch ${pitch}`),
			);
			expect(misses).toEqual([]);
		},
	);
});

describe("tradeoffScene default view keeps its axes labelled", () => {
	it.each([288, 358, 390])(
		"labels time, cost and score at the default perspective, %s px wide",
		(width) => {
			const scene = tradeoffScene(
				GRID,
				VIEW_PRESETS.perspective,
				tradeoffViewport(width, "legend"),
			);
			expect(Object.keys(scene.axisTitles).sort()).toEqual([
				"cost",
				"minutes",
				"score",
			]);
			expect(
				scene.tickLabels.filter((t) => t.key.startsWith("minutes-")).length,
			).toBeGreaterThan(0);
		},
	);
});

describe("tradeoffScene presets keep their floor axes labelled", () => {
	it.each([288, 358, 390])(
		"titles each preset's axes at %s px wide",
		(width) => {
			const titles = Object.fromEntries(
				Object.entries(VIEW_PRESETS).map(([name, angles]) => [
					name,
					Object.keys(
						tradeoffScene(GRID, angles, tradeoffViewport(width, "legend"))
							.axisTitles,
					).sort(),
				]),
			);
			expect(titles).toEqual({
				perspective: ["cost", "minutes", "score"],
				top: ["cost", "minutes"],
				under: ["cost", "minutes"],
				"cost-score": ["cost", "score"],
				"time-score": ["minutes", "score"],
			});
		},
	);
});

describe("tradeoffScene labels", () => {
	const view = BENCHMARK_VIEWS.intelligence;
	const titleText = {
		minutes: "Time per task (min)",
		cost: "Cost per task (log)",
		score: view.axisLabel,
	};

	const cases = Object.entries({
		...VIEW_PRESETS,
		turned: { yaw: 90, pitch: 0 },
		tilted: { yaw: 0, pitch: 70 },
	}).flatMap(([name, angles]) =>
		[
			tradeoffViewport(288, "legend"),
			tradeoffViewport(1440, "tags"),
			tradeoffViewport(358, "legend"),
		].map((viewport) => [name, viewport.width, angles, viewport] as const),
	);
	it("fits the upright cost title on a narrow tilted chart", () => {
		const viewport = tradeoffViewport(288, "legend");
		const title = tradeoffScene(GRID, { yaw: 0, pitch: 70 }, viewport)
			.axisTitles.cost;
		expect.assert(title);
		expect(title.angle).toBe(-90);
		expect(title.x + LABEL_HEIGHT_PX - ASCENT_PX).toBeLessThanOrEqual(
			viewport.width,
		);
		expect(title.x - ASCENT_PX).toBeGreaterThanOrEqual(0);
		expect(Math.min(title.y, viewport.height - title.y)).toBeGreaterThanOrEqual(
			widthOf(titleText.cost) / 2,
		);
	});
	it.each(cases)(
		"keeps every axis label off the points at the %s view, %s wide",
		(_, _width, angles, viewport) => {
			const scene = tradeoffScene(GRID, angles, viewport);
			const labels = [
				...scene.tickLabels.map((t) => ({
					text: t.text,
					label: { ...t, angle: 0 },
				})),
				...Object.entries(scene.axisTitles).map(([id, title]) => ({
					text: titleText[id as keyof typeof titleText],
					label: title,
				})),
			];
			for (const { text, label } of labels) {
				const hit = scene.points.find((p) =>
					covers(label, widthOf(text), p.at),
				);
				expect(
					hit &&
						`${text} ${JSON.stringify(label)} covers ${pointKey(hit.point)} ${JSON.stringify(hit.at)}`,
				).toBe(undefined);
			}
		},
	);

	it.each(cases)(
		"keeps every axis title off its own tick labels at the %s view, %s wide",
		(_, _width, angles, viewport) => {
			const scene = tradeoffScene(GRID, angles, viewport);
			for (const [id, title] of Object.entries(scene.axisTitles)) {
				const text = titleText[id as keyof typeof titleText];
				const hit = scene.tickLabels
					.filter((tick) => tick.key.startsWith(`${id}-`))
					.find((tick) =>
						cornersOf(tick).some((corner) =>
							covers(title, widthOf(text), corner),
						),
					);
				expect(hit && `${text} covers its tick ${hit.text}`).toBe(undefined);
			}
		},
	);
});
