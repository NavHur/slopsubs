import { describe, expect, it, vi } from "vite-plus/test";

import { BENCHMARK_VIEWS } from "./benchmarks";

// UTC+14, so a formatter that follows the host zone names the next day for
// any time after 10:00 UTC. Set before ./format builds its formatter.
vi.hoisted(() => {
	process.env.TZ = "Pacific/Kiritimati";
});

import {
	formatApiComparison,
	formatCost,
	formatCount,
	formatDay,
	formatDuration,
	formatIntelligence,
	formatPercent,
	formatPrice,
	formatShortCost,
	formatTokens,
	formatUsd,
	formatUsdTo,
	ratioFactor,
	formatBudget,
} from "./format";

describe("ratioFactor", () => {
	it("reads a ratio of either side as a multiple above one", () => {
		expect(ratioFactor(2.46)).toEqual({ factor: "2.5×", same: false });
		expect(ratioFactor(0.4)).toEqual({ factor: "2.5×", same: false });
	});

	it("is the same when it rounds to 1.0×", () => {
		expect(ratioFactor(1.02).same).toBe(true);
		expect(ratioFactor(0.98).same).toBe(true);
	});
});

describe("formatUsd", () => {
	it("writes the smallest amounts as plain decimals", () => {
		expect([8.7e-11, 4.3e-6, 0.00002, 0.999].map(formatUsd)).toEqual([
			"$0.000000000087",
			"$0.0000043",
			"$0.00002",
			"$1",
		]);
	});
});

describe("formatDay", () => {
	it("names the UTC day of an ISO timestamp", () => {
		expect(formatDay("2026-10-13T08:00:00Z")).toBe("Oct 13, 2026");
	});

	it("keeps the UTC day late in the evening", () => {
		expect(formatDay("2026-10-13T23:30:00Z")).toBe("Oct 13, 2026");
	});
});

describe("printed scores", () => {
	it.each([
		[31.65, "31.6"],
		[31.55, "31.6"],
		[1797.05, "1797.0"],
		[1796.94, "1796.9"],
		[70.04, "70.0"],
		[70.05, "70.0"],
		[70.06, "70.1"],
		[-0.04, "0.0"],
	])("prints %d to one decimal in both units", (score, printed) => {
		expect(formatIntelligence(score)).toBe(printed);
		expect(formatPercent(score)).toBe(`${printed}%`);
	});

	it("shows rounded Omniscience scores without a negative zero", () => {
		expect(
			[-0.11, -0.04, 0.04].map(BENCHMARK_VIEWS.omniscience.formatScore),
		).toEqual(["-0.1", "0.0", "0.0"]);
	});
});

describe("formatIntelligence", () => {
	it("shows a score to one decimal, as benchmarks report it", () => {
		expect(formatIntelligence(57.6)).toBe("57.6");
		expect(formatIntelligence(53.35)).toBe("53.4");
		expect(formatIntelligence(50)).toBe("50.0");
	});
});

describe("formatPercent", () => {
	it("shows a percentage to one decimal, with its sign", () => {
		expect(formatPercent(45.45)).toBe("45.5%");
		expect(formatPercent(4)).toBe("4.0%");
	});
});

describe("formatCost", () => {
	it("keeps both cents of an amount that has any", () => {
		expect([5.2, 0.5, 1.15, 20, 1083.4].map(formatCost)).toEqual([
			"$5.20",
			"$0.50",
			"$1.15",
			"$20",
			"$1,083",
		]);
	});
});

describe("formatShortCost", () => {
	it("prints a cost in full until it is long", () => {
		expect([0.5, 5000, 99_999].map(formatShortCost)).toEqual([
			"$0.50",
			"$5,000",
			"$99,999",
		]);
	});

	it("shortens a long cost to three digits", () => {
		expect([100_000, 123_456, 4.33e9].map(formatShortCost)).toEqual([
			"$100K",
			"$123K",
			"$4.33B",
		]);
	});
});

describe("formatPrice", () => {
	it("keeps the cents of a price from $100 up", () => {
		expect([199.99, 199.5, 200, 1500].map(formatPrice)).toEqual([
			"$199.99",
			"$199.50",
			"$200",
			"$1,500",
		]);
	});

	it("prints whole-cent prices under $100 as they are", () => {
		expect([4.99, 20, 99.99].map(formatPrice)).toEqual([
			"$4.99",
			"$20",
			"$99.99",
		]);
	});
});

describe("formatUsdTo", () => {
	it("keeps each call to its own number of decimals", () => {
		expect([2, 4, 2].map((max) => formatUsdTo(1.23456, max))).toEqual([
			"$1.23",
			"$1.2346",
			"$1.23",
		]);
	});
});

describe("formatCount", () => {
	it("keeps a decimal below ten, whole numbers below a thousand", () => {
		expect([0.42, 7.25, 38.4, 999.4].map(formatCount)).toEqual([
			"0.42",
			"7.3",
			"38",
			"999",
		]);
	});

	it("abbreviates thousands", () => {
		expect(formatCount(12_345)).toBe("12.3K");
	});

	it("does not print 1000 for a count that rounds up to it", () => {
		expect(formatCount(999.6)).toBe("1K");
		expect(formatCount(1000.4)).toBe("1K");
	});
});

describe("formatTokens", () => {
	it("abbreviates thousands and millions to three digits", () => {
		expect(formatTokens(850)).toBe("850");
		expect(formatTokens(38054)).toBe("38.1K");
		expect(formatTokens(162164)).toBe("162K");
		expect(formatTokens(1_234_567)).toBe("1.23M");
	});
});

describe("formatApiComparison", () => {
	it("says how many times cheaper a plan is than paying per token", () => {
		expect(formatApiComparison(41.3)).toBe("41× cheaper than API");
		expect(formatApiComparison(2.46)).toBe("2.5× cheaper than API");
	});

	it("says how many times pricier a plan is below a multiple of one", () => {
		expect(formatApiComparison(0.4)).toBe("2.5× pricier than API");
	});

	it("calls a plan the same cost when it rounds to the API price", () => {
		expect(formatApiComparison(1.02)).toBe("Same cost as API");
		expect(formatApiComparison(0.98)).toBe("Same cost as API");
	});
});

describe("formatDuration", () => {
	it("shows seconds alone under a minute", () => {
		expect(formatDuration(42.4)).toBe("42s");
	});

	it("shows minutes and seconds under an hour", () => {
		expect(formatDuration(711.4)).toBe("11m 51s");
		expect(formatDuration(59.6)).toBe("1m 0s");
	});

	it("shows hours and minutes from an hour up", () => {
		expect(formatDuration(3900)).toBe("1h 5m");
		expect(formatDuration(7170)).toBe("2h 0m");
	});
});

it("tells a budget apart from the price just above it", () => {
	expect(formatBudget(19.999999999999996)).toBe("$19.999999999999996");
	expect(formatBudget(20)).toBe("$20");
});
