import type { Point } from "./rects";

/** Where a drawn point's marker is, and the corners of what picks it. */
export type PressArea = { center: Point; corners: Point[] };

export function pressArea(button: HTMLElement): PressArea {
	const ring = button.querySelector("circle");
	const area = button.querySelector("polygon")?.getAttribute("points");
	if (!ring || !area) throw new Error("Missing point target");
	return {
		center: {
			x: Number(ring.getAttribute("cx")),
			y: Number(ring.getAttribute("cy")),
		},
		corners: area.split(" ").map((corner) => {
			const [x, y] = corner.split(",").map(Number);
			return { x, y };
		}),
	};
}

function distance(a: Point, b: Point) {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Drawn places are rounded to a tenth of a pixel. */
const ROUNDING_PX = 0.2;

/** Whether the area of any of `targets` reaches a spot nearer to another. */
export function takeEachOthersRoom(targets: readonly PressArea[]) {
	const centers = targets.map((target) => target.center);
	return targets.some(({ center, corners }) =>
		corners.some(
			(corner) =>
				distance(corner, center) >
				Math.min(...centers.map((c) => distance(corner, c))) + ROUNDING_PX,
		),
	);
}
