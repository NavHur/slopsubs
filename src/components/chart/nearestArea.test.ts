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

const lone = { id: "lone", x: 100, y: 50 };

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
