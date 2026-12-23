import { describe, expect, it } from "vite-plus/test";
import { xTickLabelBox, yTickLabelBox } from "./axisLabels";
import {
	type AxisReadout,
	type AxisReadouts,
	axisReadouts,
	separateReadouts,
} from "./axisReadouts";
import { chartLayout } from "./geometry";
import { overlaps } from "./rects";

describe("axisReadouts", () => {
	const desktop = chartLayout({ width: 960, height: 620 }, "tags");
	const phone = chartLayout({ width: 398, height: 0 }, "legend");
	const text = { x: "$0.15", y: "57.6" };

	it("centres the cost readout under the point, in the tick row", () => {
		const { x } = axisReadouts({ x: 500, y: 200 }, text, desktop, 960);
		expect(x.left + x.width / 2).toBe(500);
		expect(overlaps(x, xTickLabelBox("$0.1", 500, desktop))).toBe(true);
	});

	it("sets the score readout level with the point, beside the plot", () => {
		const { y } = axisReadouts({ x: 500, y: 200 }, text, desktop, 960);
		expect(y.top + y.height / 2).toBe(200);
		expect(y.left + y.width).toBeLessThanOrEqual(desktop.margin.left);
	});

	it("returns the point's position for the guides and the tooltip", () => {
		const { at } = axisReadouts({ x: 500, y: 200 }, text, desktop, 960);
		expect(at).toEqual({ x: 500, y: 200 });
	});

	it("keeps both readouts inside a phone chart", () => {
		const nearLeft = axisReadouts({ x: 37, y: 30 }, text, phone, 398);
		const nearRight = axisReadouts({ x: 396, y: 30 }, text, phone, 398);
		expect(nearLeft.x.left).toBeGreaterThanOrEqual(0);
		expect(nearLeft.y.left).toBeGreaterThanOrEqual(0);
		expect(nearRight.x.left + nearRight.x.width).toBeLessThanOrEqual(398);
	});

	it("covers only the tick labels it lands on", () => {
		const { x, y } = axisReadouts({ x: 500, y: 200 }, text, desktop, 960);
		expect(overlaps(x, xTickLabelBox("$0.2", 530, desktop))).toBe(true);
		expect(overlaps(x, xTickLabelBox("$0.5", 600, desktop))).toBe(false);
		expect(overlaps(y, yTickLabelBox("55", 212, desktop))).toBe(true);
		expect(overlaps(y, yTickLabelBox("50", 279, desktop))).toBe(false);
	});
});

describe("separateReadouts", () => {
	const layout = chartLayout({ width: 960, height: 620 }, "tags");
	const bounds = { width: 960, height: layout.height };
	const text = { x: "$0.15", y: "51.33" };
	function at(x: number, y: number) {
		return axisReadouts({ x, y }, text, layout, bounds.width);
	}

	it("moves a hovered score pill off a selected one 1.7px away", () => {
		const selected = at(500, 200);
		const hovered = at(500, 201.7);
		const moved = separateReadouts(selected, hovered, bounds);
		expect(overlaps(selected.y, moved.y)).toBe(false);
		expect(moved.y.top - selected.y.top).toBeGreaterThanOrEqual(
			selected.y.height,
		);
		expect(moved.at).toEqual(hovered.at);
	});

	it("moves a hovered cost pill off a selected one beside it", () => {
		const selected = at(500, 200);
		const hovered = at(496, 300);
		const moved = separateReadouts(selected, hovered, bounds);
		expect(overlaps(selected.x, moved.x)).toBe(false);
		expect(moved.x.top).toBe(hovered.x.top);
		expect(moved.y).toEqual(hovered.y);
	});

	it("leaves pills that do not collide where they are", () => {
		const selected = at(300, 100);
		const hovered = at(700, 400);
		expect(separateReadouts(selected, hovered, bounds)).toEqual(hovered);
	});

	it("keeps a pill inside the chart by going to the other side", () => {
		const selected = at(500, 4);
		const hovered = at(500, 3);
		const moved = separateReadouts(selected, hovered, bounds);
		expect(overlaps(selected.y, moved.y)).toBe(false);
		expect(moved.y.top).toBeGreaterThanOrEqual(0);
		const low = at(500, bounds.height - 4);
		const lower = separateReadouts(low, at(500, bounds.height - 3), bounds);
		expect(overlaps(low.y, lower.y)).toBe(false);
		expect(lower.y.top + lower.y.height).toBeLessThanOrEqual(bounds.height);
	});
});

function pills(r: { x: AxisReadout; y: AxisReadout }) {
	return [r.x, r.y];
}
function collides(a: AxisReadouts, b: AxisReadouts) {
	return pills(a).some((p) => pills(b).some((q) => overlaps(p, q)));
}

describe("separateReadouts, two pills pushed", () => {
	it("keeps a pushed score pill off the selected cost pill", () => {
		const phone = chartLayout({ width: 288, height: 288 }, "legend");
		const box = { width: 288, height: phone.height };
		function make(x: number, y: number, t: { x: string; y: string }) {
			return axisReadouts({ x, y }, t, phone, box.width);
		}
		const selected = make(45.1, 299.5, { x: "$0.0073", y: "1.7%" });
		const hovered = make(200, 303, { x: "$0.0052", y: "1.6%" });
		expect(overlaps(selected.y, hovered.y)).toBe(true);
		const moved = separateReadouts(selected, hovered, box);
		expect(collides(selected, moved)).toBe(false);
		expect(moved.at).toEqual(hovered.at);
	});

	it("keeps a pushed cost pill off the selected score pill", () => {
		const phone = chartLayout({ width: 288, height: 288 }, "legend");
		const box = { width: 288, height: phone.height };
		function make(x: number, y: number) {
			return axisReadouts(
				{ x, y },
				{ x: "$0.01", y: "1.6%" },
				phone,
				box.width,
			);
		}
		const selected = make(100, 312);
		const hovered = make(60, 100);
		const moved = separateReadouts(selected, hovered, box);
		expect(collides(selected, moved)).toBe(false);
		expect(moved.at).toEqual(hovered.at);
	});
});
