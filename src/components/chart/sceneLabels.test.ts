import { describe, expect, it } from "vite-plus/test";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import {
	TICK_LABEL_HEIGHT_PX as LABEL_HEIGHT_PX,
	TICK_LABEL_ASCENT_PX as ASCENT_PX,
	textWidth as widthOf,
} from "./axisLabels";
import { pointKey } from "./focusState";
import { AXIS_IDS, type AxisId } from "./plotSpace";
import { VIEW_PRESETS } from "./projection";
import { GRID } from "./sceneFixtures";
import type { AxisTitle } from "./sceneLabels";
import {
	MARKER_RADIUS_PX,
	tradeoffScene,
	tradeoffViewport,
} from "./tradeoffScene";

const MARKER_PX = MARKER_RADIUS_PX.worth;
const START_OF = { start: 0, middle: -0.5, end: -1 } as const;
/** Least room between an axis's title and its own tick labels (px). */
const TITLE_CLEARANCE_PX = 4;

/** Whether a label of `width` px, anchored at its baseline's `anchor` and
 * turned by `angle` degrees, comes within `clearance` px of `at`. */
function covers(
	label: { x: number; y: number; anchor: keyof typeof START_OF; angle: number },
	width: number,
	at: { x: number; y: number },
	clearance: number,
) {
	const start = START_OF[label.anchor] * width;
	const turn = (-label.angle * Math.PI) / 180;
	const dx = at.x - label.x;
	const dy = at.y - label.y;
	const along = dx * Math.cos(turn) - dy * Math.sin(turn);
	const down = dx * Math.sin(turn) + dy * Math.cos(turn);
	return (
		along >= start - clearance &&
		along <= start + width + clearance &&
		down >= -ASCENT_PX - clearance &&
		down <= LABEL_HEIGHT_PX - ASCENT_PX + clearance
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

type Titled = { id: AxisId; title: AxisTitle };

/** The titles `scene` draws, by axis. */
function titlesOf(scene: ReturnType<typeof tradeoffScene>): Titled[] {
	return AXIS_IDS.flatMap((id) => {
		const title = scene.axisTitles[id];
		return title ? [{ id, title }] : [];
	});
}

function outsideViewport(
	scene: ReturnType<typeof tradeoffScene>,
	viewport: { width: number; height: number },
) {
	const floorTicks = scene.tickLabels.filter((t) => !t.key.startsWith("score"));
	const titles = titlesOf(scene).filter(
		(t): t is Titled & { id: keyof typeof FLOOR_TITLES } => t.id !== "score",
	);
	const corners = [
		...floorTicks.flatMap(cornersOf),
		...titles.flatMap(({ id, title }) => titleCorners(id, title)),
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
			expect(Object.keys(scene.axisTitles).toSorted()).toEqual([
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
					).toSorted(),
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
describe("tradeoffScene labels, narrow", () => {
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
});

describe("tradeoffScene labels", () => {
	it.each(cases)(
		"keeps every axis label off the points at the %s view, %s wide",
		(_, _width, angles, viewport) => {
			const scene = tradeoffScene(GRID, angles, viewport);
			const labels = [
				...scene.tickLabels.map((t) => ({
					text: t.text,
					label: { ...t, angle: 0 },
				})),
				...titlesOf(scene).map(({ id, title }) => ({
					text: titleText[id],
					label: title,
				})),
			];
			for (const { text, label } of labels) {
				const hit = scene.points.find((p) =>
					covers(label, widthOf(text), p.at, MARKER_PX),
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
			for (const { id, title } of titlesOf(scene)) {
				const text = titleText[id];
				const hit = scene.tickLabels
					.filter((tick) => tick.key.startsWith(`${id}-`))
					.find((tick) =>
						cornersOf(tick).some((corner) =>
							covers(title, widthOf(text), corner, TITLE_CLEARANCE_PX),
						),
					);
				expect(hit && `${text} covers its tick ${hit.text}`).toBe(undefined);
			}
		},
	);
});
