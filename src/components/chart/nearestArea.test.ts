import { describe, expect, it } from "vite-plus/test";
import { px } from "./geometry";
import { nearestArea, type Spot } from "./nearestArea";
import { type PressArea, takeEachOthersRoom } from "./pressAreaFixtures";
import type { Point } from "./rects";

function distance(a: Point, b: Point) {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The left, right, top and bottom of an area. */
function edges(corners: readonly Point[]) {
	const xs = corners.map((corner) => corner.x);
	const ys = corners.map((corner) => corner.y);
	return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
}

const lone = { id: "lone", x: 100, y: 50 };

/** Where a chart draws a place, to the tenth pixel. */
function drawn({ x, y }: Point): Point {
	return { x: px(x), y: px(y) };
}

/** Each of `spots` and its area, as a chart draws them. */
function drawnAreas(spots: readonly Spot[]): PressArea[] {
	return spots.map((spot) => ({
		center: drawn(spot),
		corners: nearestArea(spot, spots).map(drawn),
	}));
}

/** `count` points scattered over a `side` pixel square, the same each run. */
function scattered(count: number, side: number, seed: number): Spot[] {
	let state = seed;
	function next() {
		state = (state * 1103515245 + 12345) % 2 ** 31;
		return (state / 2 ** 31) * side;
	}
	return Array.from({ length: count }, (_, index) => ({
		id: String(index),
		x: next(),
		y: next(),
	}));
}

describe("the area that picks a point", () => {
	it("is a 24 pixel square round a point with no neighbor", () => {
		const far = { id: "far", x: 124, y: 50 };
		expect(edges(nearestArea(lone, [lone, far]))).toEqual([88, 112, 38, 62]);
	});

	it("ends halfway to a neighbor beside it", () => {
		const beside = { id: "beside", x: 110, y: 50 };
		expect(edges(nearestArea(lone, [lone, beside]))).toEqual([88, 105, 38, 62]);
		expect(edges(nearestArea(beside, [lone, beside]))).toEqual([
			105, 122, 38, 62,
		]);
	});

	it("never reaches a spot that is nearer to another point", () => {
		const crowd = [
			{ id: "0", x: 0, y: 0 },
			{ id: "1", x: 7, y: 3 },
			{ id: "2", x: 9, y: -4 },
			{ id: "3", x: 9.5, y: -4 },
			{ id: "4", x: -3, y: 11 },
			{ id: "5", x: 27, y: 18 },
		];
		for (const point of crowd) {
			const area = nearestArea(point, crowd);
			expect(area.length).toBeGreaterThanOrEqual(3);
			for (const corner of area) {
				const nearest = Math.min(...crowd.map((p) => distance(corner, p)));
				expect(distance(corner, point)).toBeCloseTo(nearest);
			}
		}
	});

	it("is split between two points on one spot, so a press picks either", () => {
		const twin = { ...lone, id: "twin" };
		const both = [lone, twin];
		expect(edges(nearestArea(lone, both))).toEqual([88, 100, 38, 62]);
		expect(edges(nearestArea(twin, both))).toEqual([100, 112, 38, 62]);
	});

	it("leaves both points on a spot an area beside a close neighbor", () => {
		const twin = { ...lone, id: "twin" };
		const near = { id: "near", x: 101, y: 50 };
		const crowd = [lone, twin, near];
		expect(edges(nearestArea(lone, crowd))).toEqual([88, 94.25, 38, 62]);
		expect(edges(nearestArea(twin, crowd))).toEqual([94.25, 100.5, 38, 62]);
	});
});

describe("the area that picks a point, as drawn", () => {
	it("gives a press to the nearest point as drawn, from unrounded places", () => {
		// Two neighbors whose shared edge, drawn to the tenth pixel, crossed
		// over to the farther one.
		const crowd = [
			{ id: "astra", x: 461.56212469552065, y: 218.96385330406292 },
			{ id: "sol", x: 444.85815088803054, y: 220.745533669328 },
			{ id: "opus", x: 444.8593332992487, y: 212.1813704121127 },
		];
		expect(takeEachOthersRoom(drawnAreas(crowd))).toBe(false);
	});

	it.each([1, 2, 3, 4, 5])(
		"gives a press to the nearest point as drawn however crowded (seed %i)",
		(seed) => {
			expect(takeEachOthersRoom(drawnAreas(scattered(150, 120, seed)))).toBe(
				false,
			);
		},
	);
});
