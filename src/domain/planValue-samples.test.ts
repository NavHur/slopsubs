import { describe, expect, it } from "vite-plus/test";
import type { FamilyId, LimitSample, Plan } from "./model";
import { fable, opus, plan, reported } from "./recommend-test-fixtures";
import { planValue } from "./value";

/** Claude Ultra's price, API credit and reported caps, as issue #69 has them. */
const ultra = plan("claude-max-20x", {
	monthlyPriceUsd: 200,
	includedApiCreditUsd: 200,
	families: [opus, fable],
	reportedCap: reported({ [opus]: 3421, [fable]: 1409.8 }),
});

/** A sample of 10% of the gauge, spent as `apiUsdByFamily` says. */
function tenPercent(apiUsdByFamily: Record<string, number>): LimitSample {
	return {
		plan: ultra.id,
		from: "2026-10-12T00:00:00Z",
		to: "2026-10-12T06:00:00Z",
		startUsedPercent: 10,
		endUsedPercent: 20,
		apiUsd: Object.values(apiUsdByFamily).reduce((a, b) => a + b, 0),
		apiUsdByFamily,
		host: "mac",
	};
}

/** The family's value on the plan, which the test expects to be known. */
function valueOf(p: Plan, family: FamilyId, samples: LimitSample[]) {
	const value = planValue(p, samples).families.get(family);
	if (!value) throw new Error(`no value for ${family}`);
	return value;
}

function capsOf(samples: LimitSample[]) {
	return {
		opus: valueOf(ultra, opus, samples).allowance.capApiUsd,
		fable: valueOf(ultra, fable, samples).allowance.capApiUsd,
	};
}

describe("planValue samples against per-model reported caps", () => {
	it("keeps Fable's own cap when an Opus-only sample agrees with the report", () => {
		const { allowance, valueMultiple } = valueOf(ultra, fable, [
			tenPercent({ [opus]: 342.1 }),
		]);
		expect(allowance.basis).toBe("measured");
		expect(allowance.capApiUsd).toBeCloseTo(1409.8);
		expect(valueMultiple).toBeCloseTo(31.55, 2);
		expect(allowance.fillsFaster?.than).toBe(opus);
		expect(allowance.fillsFaster?.times).toBeCloseTo(3421 / 1409.8);
	});

	it("scales every model's cap by what one model's sample shows", () => {
		const caps = capsOf([tenPercent({ [opus]: 171.05 })]);
		expect(caps.opus).toBeCloseTo(3421 / 2);
		expect(caps.fable).toBeCloseTo(1409.8 / 2);
	});

	it("weighs each model's spend in a mixed sample by its own rate", () => {
		// 5% of the gauge on Opus and 5% on Fable, at the reported rates.
		const caps = capsOf([tenPercent({ [opus]: 171.05, [fable]: 70.49 })]);
		expect(caps.opus).toBeCloseTo(3421);
		expect(caps.fable).toBeCloseTo(1409.8);
	});

	it("pools samples by the gauge they cover", () => {
		// At the reported rates, 10% and 20% of the gauge; both read 10%.
		const caps = capsOf([
			tenPercent({ [opus]: 342.1 }),
			tenPercent({ [fable]: 281.96 }),
		]);
		expect(caps.opus).toBeCloseTo(3421 * 1.5);
		expect(caps.fable).toBeCloseTo(1409.8 * 1.5);
	});

	it("rejects a sample with spend on a model that has no reported rate", () => {
		const samples = [tenPercent({ [opus]: 300, "claude-opus-4": 42 })];
		expect(() => planValue(ultra, samples)).toThrow(
			/claude-max-20x.*claude-opus-4/,
		);
	});
});

it("gives every listed model the pooled cap when no rates are reported", () => {
	const unreported = { ...ultra, reportedCap: null };
	const samples = [tenPercent({ [opus]: 342.1 })];
	for (const family of [opus, fable]) {
		const { allowance } = valueOf(unreported, family, samples);
		expect(allowance.capApiUsd).toBeCloseTo(3421);
		expect(allowance.fillsFaster).toBeNull();
	}
});
