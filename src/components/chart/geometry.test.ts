import { scaleLinear, scaleLog } from "d3-scale";
import { describe, expect, it } from "vite-plus/test";
import { formatUsd } from "#/lib/format";
import {
	type AxisReadout,
	type AxisReadouts,
	axisReadouts,
	chartLayout,
	insetRect,
	logTickValues,
	MIN_TICK_LABEL_GAP_PX,
	overlaps,
	separateReadouts,
	tooltipPlacement,
	xTickLabelBox,
	xTicks,
	yTickLabelBox,
} from "./geometry";

const axisLayout = chartLayout({ width: 1200, height: 620 }, { labels: true });

/** Smallest clear space between neighbouring tick labels' boxes. */
const minLabelGap = (ticks: number[], x: (t: number) => number) =>
	Math.min(
		...ticks.slice(1).map((t, i) => {
			const prev = xTickLabelBox(formatUsd(ticks[i]), x(ticks[i]), axisLayout);
			const next = xTickLabelBox(formatUsd(t), x(t), axisLayout);
			return next.left - (prev.left + prev.width);
		}),
	);

describe("xTicks", () => {
	it("keeps 1-2-5 log ticks when they have room", () => {
		const x = scaleLog().domain([0.001, 1]).range([56, 1020]);
		expect(xTicks(x, "log")).toEqual([
			0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1,
		]);
	});

	it("drops to 1-3 when 1-2-5 would crowd a desktop axis", () => {
		// A ~930px chart beside the label column, spanning five decades.
		const x = scaleLog().domain([0.0007, 70]).range([56, 750]);
		expect(xTicks(x, "log")).toEqual([
			0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1, 3, 10, 30,
		]);
	});

	it("thins a narrow log axis to decades", () => {
		const x = scaleLog().domain([0.001, 10]).range([36, 360]);
		expect(xTicks(x, "log")).toEqual([0.001, 0.01, 0.1, 1, 10]);
	});

	it("skips decades when even those would crowd", () => {
		const x = scaleLog().domain([0.001, 100]).range([36, 220]);
		expect(xTicks(x, "log")).toEqual([0.001, 0.1, 10]);
	});

	it("labels a short log domain that holds no 1-2-5 tick", () => {
		// One plan at $0.003 gives a domain of 0.7× to 1.4× its cost.
		const x = scaleLog().domain([0.0021, 0.0042]).range([56, 1020]);
		const ticks = xTicks(x, "log");
		expect(ticks).toHaveLength(1);
		expect(ticks[0]).toBeGreaterThanOrEqual(0.0021);
		expect(ticks[0]).toBeLessThanOrEqual(0.0042);
	});

	it("labels a log domain that holds no 1, 2, 3 or 5 tick", () => {
		const x = scaleLog().domain([0.0036, 0.0048]).range([56, 1020]);
		const ticks = xTicks(x, "log");
		expect(ticks).toHaveLength(1);
		expect(ticks[0]).toBeGreaterThanOrEqual(0.0036);
		expect(ticks[0]).toBeLessThanOrEqual(0.0048);
	});

	it("falls back to one label when no tick count fits", () => {
		const x = scaleLinear().domain([0, 10]).range([36, 46]);
		expect(xTicks(x, "linear")).toHaveLength(1);
	});

	const widths = [220, 300, 360, 480, 640, 760, 930, 1200, 1600];
	const logDomains = [
		[0.0007, 0.02],
		[0.0007, 70],
		[0.003, 4],
		[0.02, 900],
		[0.5, 30],
	];
	const linearDomains = [
		[0, 0.03],
		[0, 1.5],
		[0, 70],
		[0, 1250],
	];
	it.each(widths)("never lets labels collide on a %ipx axis", (width) => {
		const axes = [
			...logDomains.map((d) => ({
				scale: "log" as const,
				x: scaleLog().domain(d),
			})),
			...linearDomains.map((d) => ({
				scale: "linear" as const,
				x: scaleLinear().domain(d),
			})),
		];
		for (const { scale, x } of axes) {
			x.range([36, width]);
			const ticks = xTicks(x, scale);
			const axis = `${scale} ${x.domain().join("–")} at ${width}px`;
			expect(ticks.length, axis).toBeGreaterThan(0);
			if (ticks.length > 1) {
				expect(
					minLabelGap(ticks, x),
					`${axis}: ${ticks.join(", ")}`,
				).toBeGreaterThanOrEqual(MIN_TICK_LABEL_GAP_PX);
			}
		}
	});
});

describe("logTickValues", () => {
	it("keeps a tick whose float noise would put it above the upper bound", () => {
		// 3 * 10 ** -1 is 0.30000000000000004, yet the tick is the bound 0.3.
		expect(logTickValues(0.1, 0.3, [3])).toEqual([0.3]);
	});

	it("lists ticks decade by decade, each decade in mantissa order", () => {
		expect(logTickValues(1, 100, [1, 2, 5])).toEqual([
			1, 2, 5, 10, 20, 50, 100,
		]);
	});
});

describe("chartLayout", () => {
	const labelled = { labels: true };

	it("moves labels to a legend on phone widths", () => {
		const phone = chartLayout({ width: 358, height: 0 }, labelled);
		const desktop = chartLayout({ width: 960, height: 700 }, labelled);
		expect([phone.compact, phone.endLabels]).toEqual([true, false]);
		expect([desktop.compact, desktop.endLabels]).toEqual([false, true]);
	});

	it("fills a tall container but never draws a squashed plot", () => {
		expect(chartLayout({ width: 960, height: 700 }, labelled).height).toBe(700);
		expect(chartLayout({ width: 960, height: 200 }, labelled).height).toBe(620);
	});

	it("gives the label column to the plot when labels are off", () => {
		const size = { width: 960, height: 700 };
		const on = chartLayout(size, labelled);
		const off = chartLayout(size, { labels: false });
		expect(off.endLabels).toBe(false);
		expect(off.margin.right).toBeLessThan(on.margin.right);
		expect({ ...off.margin, right: on.margin.right }).toEqual(on.margin);
	});

	it("keeps the phone layout whatever the labels setting", () => {
		const size = { width: 358, height: 0 };
		expect(chartLayout(size, { labels: false })).toEqual(
			chartLayout(size, labelled),
		);
	});
});

const coversPoint = (
	{ left, top }: { left: number; top: number },
	box: { width: number; height: number },
	point: { x: number; y: number },
) =>
	point.x >= left &&
	point.x <= left + box.width &&
	point.y >= top &&
	point.y <= top + box.height;

describe("tooltipPlacement", () => {
	const tooltip = { width: 256, height: 180 };
	const comparison = { width: 448, height: 200 };
	const desktop = { width: 960, height: 620 };
	const desktopPlot = insetRect(
		desktop,
		chartLayout(desktop, { labels: true }).margin,
	);
	const phone = { width: 398, height: 457 };
	const phonePlot = insetRect(
		phone,
		chartLayout(phone, { labels: true }).margin,
	);

	it.each([
		["top-left", { x: 150, y: 120 }],
		["top-right", { x: 680, y: 120 }],
		["bottom-left", { x: 150, y: 450 }],
	])("docks in the plot's bottom-right corner for a %s point", (_, anchor) => {
		const placement = tooltipPlacement({
			anchor,
			tooltip,
			plot: desktopPlot,
			bounds: desktop,
		});
		expect(placement).toEqual({ left: 516, top: 380 });
		// Clears both the right model label column and the x-axis margin.
		expect(placement.left + tooltip.width).toBeLessThan(
			desktopPlot.left + desktopPlot.width,
		);
		expect(placement.top + tooltip.height).toBeLessThan(
			desktopPlot.top + desktopPlot.height,
		);
	});

	it("moves to the plot's top-left corner for points in the bottom-right quadrant", () => {
		const placement = tooltipPlacement({
			anchor: { x: 600, y: 450 },
			tooltip,
			plot: desktopPlot,
			bounds: desktop,
		});
		expect(placement).toEqual({ left: 64, top: 36 });
	});

	it("flips a wide comparison card to top-left when it would reach a bottom-left point", () => {
		// Midpoint of desktopPlot is x=418; the 448px bottom-right card starts at x=324.
		const anchor = { x: 360, y: 450 };
		const placement = tooltipPlacement({
			anchor,
			tooltip: comparison,
			plot: desktopPlot,
			bounds: desktop,
		});
		expect(placement).toEqual({ left: 64, top: 36 });
		expect(coversPoint(placement, comparison, anchor)).toBe(false);
	});

	it("prefers top-left in comparison mode when bottom-right would cover the pinned point", () => {
		const hovered = { x: 680, y: 120 };
		const pinned = { x: 600, y: 450 };
		const placement = tooltipPlacement({
			anchor: hovered,
			avoid: pinned,
			tooltip: comparison,
			plot: desktopPlot,
			bounds: desktop,
		});
		expect(placement).toEqual({ left: 64, top: 36 });
		expect(coversPoint(placement, comparison, hovered)).toBe(false);
		expect(coversPoint(placement, comparison, pinned)).toBe(false);
	});

	it("still keeps the hovered point clear when neither corner avoids both compared points", () => {
		const hovered = { x: 600, y: 450 };
		const pinned = { x: 150, y: 120 };
		const placement = tooltipPlacement({
			anchor: hovered,
			avoid: pinned,
			tooltip: comparison,
			plot: desktopPlot,
			bounds: desktop,
		});
		expect(placement).toEqual({ left: 64, top: 36 });
		expect(coversPoint(placement, comparison, hovered)).toBe(false);
	});

	it("clamps a card wider than the plot inside the chart's sides", () => {
		const narrowDesktop = { width: 640, height: 620 };
		const narrowPlot = insetRect(
			narrowDesktop,
			chartLayout(narrowDesktop, { labels: true }).margin,
		);
		const placement = tooltipPlacement({
			anchor: { x: 200, y: 120 },
			tooltip: comparison,
			plot: narrowPlot,
			bounds: narrowDesktop,
		});
		expect(placement.left).toBeGreaterThanOrEqual(8);
		expect(placement.left + comparison.width).toBeLessThanOrEqual(
			narrowDesktop.width - 8,
		);
	});

	it("uses the outer corner when a comparison is wider than the plot", () => {
		const bounds = { width: 640, height: 620 };
		const plot = insetRect(
			bounds,
			chartLayout(bounds, { labels: true }).margin,
		);
		const placement = tooltipPlacement({
			anchor: { x: 400, y: 450 },
			avoid: { x: 100, y: 450 },
			tooltip: comparison,
			plot,
			bounds,
		});
		expect(placement).toEqual({ left: 8, top: 8 });
	});

	it("never covers a phone point, wherever it sits", () => {
		for (let x = 36; x <= 386; x += 25) {
			for (let y = 28; y <= 409; y += 20) {
				const point = { x, y };
				const placement = tooltipPlacement({
					anchor: point,
					tooltip,
					plot: phonePlot,
					bounds: phone,
				});
				expect(coversPoint(placement, tooltip, point)).toBe(false);
				expect(placement.left).toBeGreaterThanOrEqual(8);
				expect(placement.left + tooltip.width).toBeLessThanOrEqual(
					phone.width - 8,
				);
			}
		}
	});

	it("falls back around the point on a tiny chart where no corner clears the required gap", () => {
		const tiny = { width: 320, height: 300 };
		const tinyPlot = { left: 36, top: 28, width: 272, height: 224 };
		const point = { x: 160, y: 200 };
		const placement = tooltipPlacement({
			anchor: point,
			tooltip,
			plot: tinyPlot,
			bounds: tiny,
		});
		expect(placement.top).toBe(6);
		expect(coversPoint(placement, tooltip, point)).toBe(false);
	});
});

describe("axisReadouts", () => {
	const desktop = chartLayout({ width: 960, height: 620 }, { labels: true });
	const phone = chartLayout({ width: 398, height: 0 }, { labels: true });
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
	const layout = chartLayout({ width: 960, height: 620 }, { labels: true });
	const bounds = { width: 960, height: layout.height };
	const text = { x: "$0.15", y: "51.33" };
	const at = (x: number, y: number) =>
		axisReadouts({ x, y }, text, layout, bounds.width);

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

	const pills = (r: { x: AxisReadout; y: AxisReadout }) => [r.x, r.y];
	const collides = (a: AxisReadouts, b: AxisReadouts) =>
		pills(a).some((p) => pills(b).some((q) => overlaps(p, q)));

	it("keeps a pushed score pill off the selected cost pill", () => {
		const phone = chartLayout({ width: 288, height: 288 }, { labels: true });
		const box = { width: 288, height: phone.height };
		const make = (x: number, y: number, t: { x: string; y: string }) =>
			axisReadouts({ x, y }, t, phone, box.width);
		const selected = make(45.1, 299.5, { x: "$0.0073", y: "1.7%" });
		const hovered = make(200, 303, { x: "$0.0052", y: "1.6%" });
		expect(overlaps(selected.y, hovered.y)).toBe(true);
		const moved = separateReadouts(selected, hovered, box);
		expect(collides(selected, moved)).toBe(false);
		expect(moved.at).toEqual(hovered.at);
	});

	it("keeps a pushed cost pill off the selected score pill", () => {
		const phone = chartLayout({ width: 288, height: 288 }, { labels: true });
		const box = { width: 288, height: phone.height };
		const make = (x: number, y: number) =>
			axisReadouts({ x, y }, { x: "$0.01", y: "1.6%" }, phone, box.width);
		const selected = make(100, 312);
		const hovered = make(60, 100);
		const moved = separateReadouts(selected, hovered, box);
		expect(collides(selected, moved)).toBe(false);
		expect(moved.at).toEqual(hovered.at);
	});
});
