import { describe, expect, it } from "vite-plus/test";
import { chartLayout } from "./geometry";
import { insetRect } from "./rects";
import { tooltipPlacement } from "./tooltipPlacement";

const tooltip = { width: 256, height: 180 };
const comparison = { width: 448, height: 200 };
const desktop = { width: 960, height: 620 };
const desktopPlot = insetRect(desktop, chartLayout(desktop, "tags").margin);
/** How far inside a corner of the plot the card docks (px). */
const INSET_PX = 8;
const topLeft = {
	left: desktopPlot.left + INSET_PX,
	top: desktopPlot.top + INSET_PX,
};
const bottomRight = {
	left: desktopPlot.left + desktopPlot.width - INSET_PX - tooltip.width,
	top: desktopPlot.top + desktopPlot.height - INSET_PX - tooltip.height,
};
const phone = { width: 398, height: 457 };
const phonePlot = insetRect(phone, chartLayout(phone, "legend").margin);

function coversPoint(
	{ left, top }: { left: number; top: number },
	box: { width: number; height: number },
	point: { x: number; y: number },
) {
	return (
		point.x >= left &&
		point.x <= left + box.width &&
		point.y >= top &&
		point.y <= top + box.height
	);
}

describe("tooltipPlacement, plot corners", () => {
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
		// Clears both the right model label column and the x-axis margin.
		expect(placement).toEqual(bottomRight);
	});

	it("moves to the plot's top-left corner for points in the bottom-right quadrant", () => {
		const placement = tooltipPlacement({
			anchor: { x: 600, y: 450 },
			tooltip,
			plot: desktopPlot,
			bounds: desktop,
		});
		expect(placement).toEqual(topLeft);
	});
});

describe("tooltipPlacement, comparing", () => {
	it("flips a wide comparison card to top-left when it would reach a bottom-left point", () => {
		// Midpoint of desktopPlot is x=418; the 448px bottom-right card starts at x=324.
		const anchor = { x: 360, y: 450 };
		const placement = tooltipPlacement({
			anchor,
			tooltip: comparison,
			plot: desktopPlot,
			bounds: desktop,
		});
		expect(placement).toEqual(topLeft);
		expect(coversPoint(placement, comparison, anchor)).toBe(false);
	});

	it("prefers top-left in comparison mode when bottom-right would cover the pinned point", () => {
		const hovered = { x: 680, y: 120 };
		const pinned = { x: 600, y: 450 };
		const placement = tooltipPlacement({
			anchor: hovered,
			avoid: [pinned],
			tooltip: comparison,
			plot: desktopPlot,
			bounds: desktop,
		});
		expect(placement).toEqual(topLeft);
		expect(coversPoint(placement, comparison, hovered)).toBe(false);
		expect(coversPoint(placement, comparison, pinned)).toBe(false);
	});

	it("still keeps the hovered point clear when neither corner avoids both compared points", () => {
		const hovered = { x: 600, y: 450 };
		const pinned = { x: 150, y: 120 };
		const placement = tooltipPlacement({
			anchor: hovered,
			avoid: [pinned],
			tooltip: comparison,
			plot: desktopPlot,
			bounds: desktop,
		});
		expect(placement).toEqual(topLeft);
		expect(coversPoint(placement, comparison, hovered)).toBe(false);
	});
});

describe("tooltipPlacement, comparing", () => {
	it("keeps clear of the first points it is given when no corner clears them all", () => {
		const anchor = { x: 700, y: 120 };
		const underBottomRight = { x: 600, y: 450 };
		const underTopLeft = { x: 150, y: 120 };
		function covered(avoid: { x: number; y: number }[]) {
			const placement = tooltipPlacement({
				anchor,
				avoid,
				tooltip: comparison,
				plot: desktopPlot,
				bounds: desktop,
			});
			return avoid.filter((p) => coversPoint(placement, comparison, p));
		}
		expect(covered([underBottomRight, underTopLeft])).toEqual([underTopLeft]);
		expect(covered([underTopLeft, underBottomRight])).toEqual([
			underBottomRight,
		]);
	});
});

describe("tooltipPlacement, tight charts", () => {
	it("clamps a card wider than the plot inside the chart's sides", () => {
		const narrowDesktop = { width: 640, height: 620 };
		const narrowPlot = insetRect(
			narrowDesktop,
			chartLayout(narrowDesktop, "tags").margin,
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
		const plot = insetRect(bounds, chartLayout(bounds, "tags").margin);
		const placement = tooltipPlacement({
			anchor: { x: 400, y: 450 },
			avoid: [{ x: 100, y: 450 }],
			tooltip: comparison,
			plot,
			bounds,
		});
		expect(placement).toEqual({ left: 8, top: 8 });
	});
});

describe("tooltipPlacement, phones", () => {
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
