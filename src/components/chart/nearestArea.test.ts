import { describe, expect, it } from "vite-plus/test";
import { nearestArea } from "./nearestArea";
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

const lone = { x: 100, y: 50 };

describe("the area that picks a point", () => {
	it("is a 24 pixel square round a point with no neighbor", () => {
		const far = { x: 124, y: 50 };
		expect(edges(nearestArea(lone, [lone, far]))).toEqual([88, 112, 38, 62]);
	});

	it("ends halfway to a neighbor beside it", () => {
		const beside = { x: 110, y: 50 };
		expect(edges(nearestArea(lone, [lone, beside]))).toEqual([88, 105, 38, 62]);
		expect(edges(nearestArea(beside, [lone, beside]))).toEqual([
			105, 122, 38, 62,
		]);
	});

	it("never reaches a spot that is nearer to another point", () => {
		const crowd = [
			{ x: 0, y: 0 },
			{ x: 7, y: 3 },
			{ x: 9, y: -4 },
			{ x: 9.5, y: -4 },
			{ x: -3, y: 11 },
			{ x: 27, y: 18 },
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

	it("is whole for each of two points on one spot", () => {
		expect(edges(nearestArea(lone, [lone, { ...lone }]))).toEqual([
			88, 112, 38, 62,
		]);
	});
});
