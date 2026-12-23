import { describe, expect, it } from "vite-plus/test";
import { floorAxisSide } from "./floorAxes";
import {
	type Angles,
	type Camera,
	project,
	VIEW_PRESETS,
	type Vec3,
} from "./projection";

function camera(angles: Angles): Camera {
	return {
		...angles,
		scale: 100,
		x: 0,
		y: 0,
	};
}

/** The floor coordinate across the axis that its labelled edge sits at. */
function sideOf(id: "minutes" | "cost", angles: Angles) {
	const [x, y] = floorAxisSide(id, angles).at(1);
	return id === "minutes" ? y : x;
}

/** Camera angles all the way round, from steeply below to steeply above. */
const SWEEP: Angles[] = Array.from(
	{ length: 24 },
	(_, i) => -180 + i * 15,
).flatMap((yaw) =>
	[-80, -40, -10, 10, 40, 80].map((pitch) => ({ yaw, pitch })),
);

/** The same spot on the parallel floor edge across the axis. */
function opposite(id: "minutes" | "cost", [x, y, z]: Vec3): Vec3 {
	return id === "minutes" ? [x, -y, z] : [-x, y, z];
}

describe("floorAxisSide", () => {
	it("labels cost along the near edge and time along the near right edge from the default angle", () => {
		expect(sideOf("cost", VIEW_PRESETS.perspective)).toBe(-1);
		expect(sideOf("minutes", VIEW_PRESETS.perspective)).toBe(1);
		const outward = floorAxisSide("minutes", VIEW_PRESETS.perspective).outward;
		expect(outward.x).toBeGreaterThan(0);
		expect(outward.y).toBeGreaterThan(0);
	});

	it("keeps those edges from above, and takes the far ones from below", () => {
		expect(sideOf("cost", VIEW_PRESETS.top)).toBe(-1);
		expect(sideOf("minutes", VIEW_PRESETS.top)).toBe(1);
		expect(sideOf("cost", VIEW_PRESETS.under)).toBe(1);
		expect(sideOf("minutes", VIEW_PRESETS.under)).toBe(-1);
	});

	it.each([
		["minutes", VIEW_PRESETS["time-score"]],
		["cost", VIEW_PRESETS["cost-score"]],
	] as const)(
		"sets %s labels straight under a flat side view's axis",
		(id, angles) => {
			const side = floorAxisSide(id, angles);
			expect(side.outward.x).toBeCloseTo(0);
			expect(side.outward.y).toBeCloseTo(1);
			expect(side.angle).toBeCloseTo(0);
		},
	);

	it.each(["minutes", "cost"] as const)(
		"takes %s's edge on the floor's lower outline, whichever way the camera turns",
		(id) => {
			for (const angles of SWEEP) {
				const side = floorAxisSide(id, angles);
				const labelled = project(side.at(1), camera(angles));
				const other = project(opposite(id, side.at(1)), camera(angles));
				expect(side.outward.y).toBeGreaterThan(-1e-9);
				expect(labelled.y).toBeGreaterThanOrEqual(other.y - 1e-9);
				expect(Math.abs(side.angle)).toBeLessThanOrEqual(90);
			}
		},
	);
});
