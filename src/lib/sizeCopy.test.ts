import { describe, expect, it } from "vite-plus/test";
import { fable, max, opus, plan, pro } from "#/domain/recommend-test-fixtures";
import { planValue } from "#/domain/value";
import { multipleLine, samplesLine } from "./sizeCopy";

describe("what a plan gives for its price", () => {
	it("is one multiple when every model gets the same", () => {
		// $300 a week is $1,300 a month, for $20.
		expect(multipleLine(planValue(pro, []))).toBe(
			"Filled up, it gives about 65× its price in API usage.",
		);
	});

	it("is a range when the models differ", () => {
		expect(multipleLine(planValue(max, []))).toMatch(
			/^Filled up, it gives about \d+–\d+× its price in API usage, depending on the model\.$/,
		);
	});

	it("isn't about for a published size", () => {
		const sure = plan("sure", {
			publishedAllowance: {
				url: "https://example.com/prices",
				basis: "The pricing page",
				apiUsdPerMonthByFamily: { [opus]: 1300 },
			},
		});
		expect(multipleLine(planValue(sure, []))).toBe(
			"Filled up, it gives 65× its price in API usage.",
		);
	});

	it("isn't said of a plan with no known size", () => {
		const unsized = plan("unsized", { families: [opus, fable] });
		expect(multipleLine(planValue(unsized, []))).toBeNull();
	});
});

it("says how much of a plan's limit our own samples saw, if any did", () => {
	const sample = {
		plan: pro.id,
		from: "2026-10-12T00:00:00Z",
		to: "2026-10-12T06:00:00Z",
		startUsedPercent: 10,
		endUsedPercent: 35,
		apiUsd: 75,
		apiUsdByFamily: { [opus]: 75 },
		host: "mac" as const,
	};
	expect(samplesLine(planValue(pro, [sample]))).toBe(
		"Our samples (1) cover 25% of the weekly gauge.",
	);
	expect(samplesLine(planValue(pro, []))).toBeNull();
});
