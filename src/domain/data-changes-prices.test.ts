import { describe, expect, it } from "vite-plus/test";
import { requireValue } from "#/lib/requireValue";
import { hasDataChanges, summarizeDataChanges } from "./data-changes";
import { argon, astra, point, snapshot } from "./data-changes-test-fixtures";
import type { BenchmarkPoint } from "./model";
import { familyId } from "./test-ids";

function complete(output: number) {
	return point(astra, {
		inputPricePerMTokUsd: 2,
		outputPricePerMTokUsd: output,
	});
}

describe("summarizeDataChanges prices", () => {
	it("reports a complete effort's output change behind an output-only one", () => {
		const outputOnly = point(astra, {
			id: "astra-low",
			effort: "low",
			inputPricePerMTokUsd: null,
			outputPricePerMTokUsd: 10,
		});
		const changes = summarizeDataChanges(
			snapshot({ shipped: [outputOnly, complete(12)] }),
			snapshot({ shipped: [outputOnly, complete(11)] }),
		);
		expect(changes.prices.map((p) => [p.before, p.after])).toEqual([
			[
				{ input: 2, output: 12 },
				{ input: 2, output: 11 },
			],
		]);
	});
});

describe("summarizeDataChanges partial prices", () => {
	it("reports a complete effort's input change behind an output-only one", () => {
		const outputOnly = point(astra, {
			id: "astra-low",
			effort: "low",
			inputPricePerMTokUsd: null,
		});
		const changes = summarizeDataChanges(
			snapshot({ shipped: [outputOnly, point(astra)] }),
			snapshot({
				shipped: [outputOnly, point(astra, { inputPricePerMTokUsd: 1.5 })],
			}),
		);
		expect(changes.prices.map((p) => [p.before, p.after])).toEqual([
			[
				{ input: 2, output: 10 },
				{ input: 1.5, output: 10 },
			],
		]);
	});

	it("reports an output-only price change while input is unpriced", () => {
		const unpriced = { inputPricePerMTokUsd: null };
		const changes = summarizeDataChanges(
			snapshot({ shipped: [point(astra, unpriced)] }),
			snapshot({
				shipped: [point(astra, { ...unpriced, outputPricePerMTokUsd: 12 })],
			}),
		);
		expect(changes.prices.map((p) => [p.before, p.after])).toEqual([
			[
				{ input: null, output: 10 },
				{ input: null, output: 12 },
			],
		]);
	});
});

describe("summarizeDataChanges unpriced", () => {
	it("reports a price that appears or disappears", () => {
		const unpriced = point(astra, {
			inputPricePerMTokUsd: null,
			outputPricePerMTokUsd: null,
		});
		const priced = point(astra);
		const appears = summarizeDataChanges(
			snapshot({ shipped: [unpriced] }),
			snapshot({ shipped: [priced] }),
		);
		const disappears = summarizeDataChanges(
			snapshot({ shipped: [priced] }),
			snapshot({ shipped: [unpriced] }),
		);
		expect(appears.prices.map((p) => p.before)).toEqual([
			{ input: null, output: null },
		]);
		expect(disappears.prices.map((p) => p.after)).toEqual([
			{ input: null, output: null },
		]);
	});

	it("reports nothing for prices that stay unpriced", () => {
		const unpriced = point(astra, {
			inputPricePerMTokUsd: null,
			outputPricePerMTokUsd: null,
		});
		const changes = summarizeDataChanges(
			snapshot({ shipped: [unpriced] }),
			snapshot({ shipped: [unpriced] }),
		);
		expect(changes.prices).toEqual([]);
	});
});

describe("summarizeDataChanges raw files", () => {
	it("reports a file whose only change is a field the schema drops", () => {
		const changes = summarizeDataChanges(
			snapshot({ unparsedModelFields: { released: "2026-05-01" } }),
			snapshot({ unparsedModelFields: { released: "2026-05-02" } }),
		);
		expect(changes.changedFiles).toEqual(["benchmarks.json"]);
		expect(hasDataChanges(changes)).toBe(true);
	});
});

describe("summarizeDataChanges list prices", () => {
	it("reports a list-price change once per family", () => {
		const changes = summarizeDataChanges(
			snapshot({
				shipped: [
					point(astra),
					point(astra, { id: "gpt-6-astra-low", effort: "low" }),
				],
			}),
			snapshot({
				shipped: [
					point(astra, { inputPricePerMTokUsd: 1.5 }),
					point(astra, {
						id: "gpt-6-astra-low",
						effort: "low",
						inputPricePerMTokUsd: 1.5,
					}),
				],
			}),
		);
		expect(changes.prices).toEqual([
			{
				family: astra,
				name: "GPT-6 Astra",
				effortLabel: null,
				before: { input: 2, output: 10 },
				after: { input: 1.5, output: 10 },
			},
		]);
	});

	it("reads a family's list price from a priced point", () => {
		const unpriced = point(astra, {
			id: "gpt-6-astra-low",
			effort: "low",
			inputPricePerMTokUsd: null,
			outputPricePerMTokUsd: null,
		});
		const changes = summarizeDataChanges(
			snapshot({ shipped: [unpriced, point(astra)] }),
			snapshot({
				shipped: [unpriced, point(astra, { outputPricePerMTokUsd: 12 })],
			}),
		);
		expect(changes.prices.map((p) => p.after)).toEqual([
			{ input: 2, output: 12 },
		]);
	});
});

describe("summarizeDataChanges plan values", () => {
	it("reports a plan whose value multiple changed", () => {
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({ weeklyCapApiUsd: 1200 }),
		);
		expect(changes.planValues).toHaveLength(1);
		const [value] = changes.planValues;
		expect(value).toMatchObject({
			planId: "chatgpt-pro-200",
			family: astra,
			name: "GPT-6 Astra",
		});
		expect(
			requireValue(value.after, "after") / requireValue(value.before, "before"),
		).toBeCloseTo(1.2);
		expect(changes.changedFiles).toEqual(["plans.json"]);
	});
});

describe("summarizeDataChanges per-effort prices", () => {
	it("lists the one effort whose price changed", () => {
		const low = {
			id: "gpt-6-astra-low",
			effort: "low",
			effortLabel: "Low",
		} as const;
		const changes = summarizeDataChanges(
			snapshot({ shipped: [point(astra), point(astra, low)] }),
			snapshot({
				shipped: [
					point(astra),
					point(astra, { ...low, inputPricePerMTokUsd: 20 }),
				],
			}),
		);
		expect(changes.prices).toEqual([
			{
				family: astra,
				name: "GPT-6 Astra",
				effortLabel: "Low",
				before: { input: 2, output: 10 },
				after: { input: 20, output: 10 },
			},
		]);
	});
});

describe("summarizeDataChanges added families", () => {
	it("lists a newly shipped family's scores and price", () => {
		const nova = familyId("nova-1");
		const fresh = point(nova, {
			name: "Nova 1",
			score: 99,
			inputPricePerMTokUsd: 500,
		});
		const changes = summarizeDataChanges(
			snapshot(),
			snapshot({
				catalog: [point(astra), point(argon), fresh],
				shipped: [point(astra), fresh],
			}),
		);
		expect(changes.familiesAdded.map((f) => f.family)).toEqual([nova]);
		expect(changes.scores).toContainEqual(
			expect.objectContaining({
				benchmark: "intelligence",
				family: nova,
				kind: "new",
			}),
		);
		expect(changes.prices).toContainEqual(
			expect.objectContaining({
				family: nova,
				before: { input: null, output: null },
				after: { input: 500, output: 10 },
			}),
		);
	});
});

const lowEffort = {
	id: "gpt-6-astra-low",
	effort: "low",
	effortLabel: "Low",
} as const;

function priceLines(before: BenchmarkPoint[], after: BenchmarkPoint[]) {
	return summarizeDataChanges(
		snapshot({ shipped: before }),
		snapshot({ shipped: after }),
	).prices.map((p) => [p.effortLabel, p.before.input, p.after.input]);
}

describe("summarizeDataChanges one-sided efforts", () => {
	const pricey = point(astra, { ...lowEffort, inputPricePerMTokUsd: 20 });

	it("lists an added effort's price beside a shared effort's move", () => {
		const moved = point(astra, { inputPricePerMTokUsd: 20 });
		expect(priceLines([point(astra)], [moved, pricey])).toEqual([
			["High", 2, 20],
			["Low", null, 20],
		]);
	});

	it("lists a dropped effort's price", () => {
		expect(priceLines([point(astra), pricey], [point(astra)])).toEqual([
			["Low", 20, null],
		]);
	});

	it("lists each price of a new family whose efforts differ", () => {
		const nova = familyId("nova-1");
		const high = point(nova, { inputPricePerMTokUsd: 500 });
		const low = point(nova, { ...lowEffort, inputPricePerMTokUsd: 5 });
		expect(priceLines([point(astra)], [point(astra), high, low])).toEqual([
			["High", null, 500],
			["Low", null, 5],
		]);
	});
});
