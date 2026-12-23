import { describe, expect, it } from "vite-plus/test";
import { chartLayout, compactRightPx } from "./geometry";

describe("chartLayout", () => {
	it("reserves extra room for compact linear labels", () => {
		const phone = { width: 358, height: 0 };
		const { log, linear } = compactRightPx;
		expect(chartLayout(phone, "legend", log).margin.right).toBe(12);
		expect(chartLayout(phone, "legend", linear).margin.right).toBe(24);
	});

	it("draws a squarer plot on phone widths", () => {
		const phone = chartLayout({ width: 358, height: 0 }, "legend");
		const desktop = chartLayout({ width: 960, height: 700 }, "tags");
		expect([phone.compact, desktop.compact]).toEqual([true, false]);
	});

	it("fills a tall container but never draws a squashed plot", () => {
		expect(chartLayout({ width: 960, height: 700 }, "tags").height).toBe(700);
		expect(chartLayout({ width: 960, height: 200 }, "tags").height).toBe(620);
	});

	it("gives the tag column to the plot, and keeps a fixed height over the legend, when the legend names the models", () => {
		const size = { width: 960, height: 700 };
		const tags = chartLayout(size, "tags");
		const legend = chartLayout(size, "legend");
		expect(legend.margin.right).toBeLessThan(tags.margin.right);
		expect({ ...legend.margin, right: tags.margin.right }).toEqual(tags.margin);
		expect(legend.height).toBe(620);
	});
});
