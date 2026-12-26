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
	labelRoom,
	positionOf,
	priceStrip,
	steppedAmount,
	stripEnd,
	stripScale,
	stripTicks,
} from "./weekStrip";

describe("stripScale", () => {
	it("leaves room past where the last plan runs out", () => {
		expect(stripScale(250, 4595)).toEqual({ min: 1, max: 10_000 });
	});

	it("grows to a week larger than that, or smaller than 1", () => {
		expect(stripScale(50_000, 4595)).toEqual({ min: 1, max: 100_000 });
		expect(stripScale(0.3, 4595)).toEqual({ min: 0.1, max: 10_000 });
	});

	it("ends at the largest amount the page takes", () => {
		const { maximum } = ENTRY_RANGE;
		expect(stripScale(maximum, 4595)).toEqual({ min: 1, max: maximum });
	});

	it("still spans a range when no plan covers anything", () => {
		expect(stripScale(5, 0)).toEqual({ min: 1, max: 10 });
	});
});

describe("places on the strip", () => {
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

	it("have a tick at each power of ten", () => {
		expect(stripTicks(scale)).toEqual([1, 10, 100, 1000, 10_000]);
		expect(stripTicks({ min: 0.1, max: 40 })).toEqual([0.1, 1, 10]);
	});

	it("have fewer, evenly apart, on a long strip", () => {
		expect(stripTicks({ min: 1, max: 2e8 })).toEqual([1, 100, 1e4, 1e6, 1e8]);
		const { minimum, maximum } = ENTRY_RANGE;
		expect(stripTicks({ min: minimum, max: maximum })).toEqual([
			1e-6, 1e-3, 1, 1e3, 1e6, 1e9,
		]);
	});
});

describe("steppedAmount", () => {
	const scale = { min: 1, max: 10_000 };
	const week = { amount: 250, unit: "apiUsd" as const };

	it("moves by hundredths of the strip, to round amounts", () => {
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

	it("stays on the strip", () => {
		expect(steppedAmount(scale, { ...week, amount: 10_000 }, 10)).toBe(10_000);
		expect(steppedAmount(scale, { ...week, amount: 1 }, -10)).toBe(1);
	});
});

/** The strip for a week of Opus in API-priced dollars, over Pro and Max. */
function strip(week: number, held?: { min: number; max: number }) {
	const result = ranked(recommend([max, pro], apiUsd(week, [opus])));
	return { result, ...priceStrip(result, week, held) };
}

/** What covers each run, with the one this week falls in marked. */
function runs({ segments }: Pick<ReturnType<typeof strip>, "segments">) {
	return segments.map(({ covers, current }) => {
		const name = covers === "none" ? "none" : (covers?.id ?? "per token");
		return current ? `[${name}]` : name;
	});
}

describe("a step from a typed fraction of a task", () => {
	const widest = { min: 1, max: ENTRY_RANGE.maximum };
	const typed = { amount: 1.1, unit: "tasks" as const };

	it("never goes the other way", () => {
		expect(steppedAmount(widest, typed, 1)).toBe(2);
		expect(steppedAmount(widest, typed, -1)).toBeLessThan(1.1);
	});
});

describe("labelRoom", () => {
	const run = { from: 40, to: 100 };

	it("is the whole run while the handle is elsewhere", () => {
		expect(labelRoom(run, 20)).toEqual({ ...run, side: "end" });
	});

	it.each([
		[50, { from: 50, to: 100, side: "end" }],
		[90, { from: 40, to: 90, side: "start" }],
		[100, { from: 40, to: 100, side: "start" }],
	])("is the wider side of a handle at %s", (handle, room) => {
		expect(labelRoom(run, handle)).toEqual(room);
	});
});

describe("priceStrip", () => {
	it("runs from paying per token, through each plan, to none", () => {
		expect(runs(strip(100))).toEqual(["per token", "[pro]", "max", "none"]);
	});

	it.each([
		[2, "[per token]"],
		[1000, "[max]"],
		[5000, "[none]"],
	])("marks what covers a $%s week", (week, marked) => {
		const all = runs(strip(week));
		expect(all.filter((run) => run.startsWith("["))).toEqual([marked]);
	});

	it("fills the strip end to end", () => {
		const { segments } = strip(100);
		expect(segments[0].from).toBe(0);
		expect(segments.at(-1)?.to).toBe(100);
		for (const [i, { to }] of segments.slice(0, -1).entries())
			expect(segments[i + 1].from).toBe(to);
	});

	it("tells the ends that rest on an estimate from the exact ones", () => {
		// Pro pays off at an exact price; both caps are somebody's estimate.
		const ends = strip(100).segments.map(({ estimated }) => estimated);
		expect(ends).toEqual([false, true, true, false]);
	});

	it("keeps the scale it is held to while the week changes under it", () => {
		const held = { min: 1, max: 4000 };
		expect(strip(3900).scale.max).toBeGreaterThan(held.max / 2);
		expect(strip(3900, held).scale).toBe(held);
		expect(strip(9000, held).segments.at(-1)?.to).toBe(100);
	});

	it("reaches as far as the question must keep room for", () => {
		const { result, scale } = strip(100);
		expect(stripEnd(result, 100)).toBe(scale.max);
	});
});
