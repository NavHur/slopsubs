import { describe, expect, it } from "vite-plus/test";
import {
	apiUsd,
	max,
	opus,
	pro,
	ranked,
	recommend,
} from "#/domain/recommend-test-fixtures";
import { ENTRY_RANGE } from "./numberEntry";
import {
	amountAt,
	positionOf,
	sliderScale,
	steppedAmount,
	weekSlider,
} from "./weekSlider";

describe("sliderScale", () => {
	it("leaves room past where the last plan runs out", () => {
		expect(sliderScale(250, 4595)).toEqual({ min: 1, max: 10_000 });
	});

	it("grows to a week larger than that, or smaller than 1", () => {
		expect(sliderScale(50_000, 4595)).toEqual({ min: 1, max: 100_000 });
		expect(sliderScale(0.3, 4595)).toEqual({ min: 0.1, max: 10_000 });
	});

	it("ends at the largest amount the page takes", () => {
		const { maximum } = ENTRY_RANGE;
		expect(sliderScale(maximum, 4595)).toEqual({ min: 1, max: maximum });
	});

	it("still spans a range when no plan holds anything", () => {
		expect(sliderScale(5, 0)).toEqual({ min: 1, max: 10 });
	});
});

describe("places on the slider", () => {
	const scale = { min: 1, max: 10_000 };

	it("are the same distance apart for each power of ten", () => {
		const places = [1, 10, 100, 1000, 10_000].map((n) => positionOf(scale, n));
		expect(places.map((place) => Math.round(place))).toEqual([
			0, 25, 50, 75, 100,
		]);
	});

	it("stop at the ends", () => {
		expect(positionOf(scale, 0.5)).toBe(0);
		expect(positionOf(scale, 20_000)).toBe(100);
	});

	it("read back as round amounts", () => {
		expect(amountAt(scale, positionOf(scale, 250), "apiUsd")).toBe(250);
		expect(amountAt(scale, 60, "apiUsd")).toBe(250);
		expect(amountAt(scale, 10, "tasks")).toBe(3);
	});
});

describe("steppedAmount", () => {
	const scale = { min: 1, max: 10_000 };
	const week = { amount: 250, unit: "apiUsd" as const };

	it("moves by hundredths of the slider, to round amounts", () => {
		expect(steppedAmount(scale, week, 1)).toBe(270);
		expect(steppedAmount(scale, week, -1)).toBe(230);
		expect(steppedAmount(scale, week, 10)).toBe(630);
	});

	it("always moves, where a hundredth rounds back to the same amount", () => {
		const tasks = { amount: 3, unit: "tasks" as const };
		expect(steppedAmount(scale, tasks, 1)).toBe(4);
		expect(steppedAmount(scale, tasks, -1)).toBe(2);
		expect(steppedAmount({ min: 1, max: 20 }, week, 1)).toBeLessThanOrEqual(20);
	});

	it("stays on the slider", () => {
		expect(steppedAmount(scale, { ...week, amount: 10_000 }, 10)).toBe(10_000);
		expect(steppedAmount(scale, { ...week, amount: 1 }, -10)).toBe(1);
	});
});

describe("a step from a typed fraction of a task", () => {
	const widest = { min: 1, max: ENTRY_RANGE.maximum };
	const typed = { amount: 1.1, unit: "tasks" as const };

	it("never goes the other way", () => {
		expect(steppedAmount(widest, typed, 1)).toBe(2);
		expect(steppedAmount(widest, typed, -1)).toBeLessThan(1.1);
	});
});

/** The slider for a week of Opus in API-priced dollars, over Pro and Max. */
function slider(week: number, held?: { min: number; max: number }) {
	const result = ranked(recommend([max, pro], apiUsd(week, [opus])));
	return weekSlider(result, week, held);
}

/** The weeks at which the slider marks a change of answer. */
function changesAt(week: number) {
	const { scale, changes } = slider(week);
	return changes.map((place) => Math.round(amountAt(scale, place, "tasks")));
}

describe("weekSlider", () => {
	it("marks where another plan becomes the answer, and where none does", () => {
		// Pro pays off from $4.62 a week and holds $300; Max holds $1,523.
		expect(changesAt(100)).toEqual([5, 300, 1500]);
	});

	it("marks the same places whatever the week is", () => {
		expect(changesAt(1000)).toEqual(changesAt(100));
	});

	it("keeps the scale it is held to while the week changes under it", () => {
		const held = { min: 1, max: 4000 };
		expect(slider(3900).scale.max).toBeGreaterThan(held.max / 2);
		expect(slider(3900, held).scale).toBe(held);
	});

	it("leaves out a change that is off the scale it is held to", () => {
		expect(slider(100, { min: 1, max: 1000 }).changes).toHaveLength(2);
	});
});
