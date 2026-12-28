import { scaleLog } from "d3-scale";
import { describe, expect, it } from "vite-plus/test";
import { formatCount } from "#/lib/format";
import {
	COLUMN_GAP_PX,
	rangeLayout,
	rangeScale,
	rangeTicks,
} from "./rangeGeometry";

describe("rangeLayout", () => {
	it("stacks label and value above the track on phones", () => {
		expect(rangeLayout(390)).toMatchObject({ compact: true, trackWidth: 390 });
	});

	it("gives the track what the label and value columns leave", () => {
		expect(rangeLayout(1000)).toMatchObject({
			compact: false,
			trackWidth: 1000 - 290 - 170 - 2 * COLUMN_GAP_PX,
		});
	});
});

describe("rangeTicks", () => {
	it("uses 1-2-5 ticks when they fit", () => {
		expect(rangeTicks(rangeScale([10, 400], 800))).toEqual([
			10, 20, 50, 100, 200, 500,
		]);
	});

	it("thins to powers of ten on a narrow track", () => {
		expect(rangeTicks(rangeScale([1, 10_000], 400))).toEqual([
			1, 10, 100, 1000, 10_000,
		]);
	});

	it("skips powers of ten when even those crowd", () => {
		// 224px of track fits three labels across seven decades.
		expect(rangeTicks(rangeScale([1, 1_000_000], 240))).toEqual([
			1, 1000, 1_000_000,
		]);
	});
});

describe("rangeTicks, narrow domains", () => {
	it.each([3.5, 6.5])("labels the axis of the single value %s", (value) => {
		// Neither padded domain holds a 1, 2 or 5 multiple.
		const ticks = rangeTicks(rangeScale([value], 600));
		expect(ticks.length).toBeGreaterThan(0);
		expect(ticks.length).toBeLessThanOrEqual(10);
	});

	it.each([600, 746])(
		"labels a single 13 with exact whole ticks at %spx",
		(width) => {
			const ticks = rangeTicks(rangeScale([13], width));
			expect(ticks.length).toBeGreaterThan(0);
			for (const tick of ticks) {
				expect(formatCount(tick)).toBe(String(tick));
			}
			expect(new Set(ticks.map(formatCount)).size).toBe(ticks.length);
		},
	);

	it("keeps ticks inside a sub-dollar domain", () => {
		expect(rangeTicks(rangeScale([0.004, 0.09], 600))).toEqual([
			0.005, 0.01, 0.02, 0.05, 0.1,
		]);
	});

	it("keeps a tick at the domain's lower bound despite float noise", () => {
		// 3 * 10 ** -1 is 0.30000000000000004, the domain's own lower bound.
		const x = scaleLog()
			.domain([3 * 10 ** -1, 1000])
			.range([0, 600]);
		expect(rangeTicks(x)).toEqual([0.3, 1, 3, 10, 30, 100, 300, 1000]);
	});
});
