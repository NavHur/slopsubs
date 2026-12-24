// A measured plan and its benchmark points for the value line tests.

import type { BenchmarkPoint, FamilyId, LimitSample, Plan } from "./model";
import { familyId, planId } from "./test-ids";
import { linePoints, planValue, valueLines } from "./value";

/** Every plotted point, line by line. */
export function valuePoints(input: Parameters<typeof valueLines>[0]) {
	return linePoints(valueLines(input));
}

export const opus = familyId("claude-opus-5-5");
export const maxPlan = planId("claude-max-20x");

export const plan: Plan = {
	id: maxPlan,
	vendor: "Anthropic",
	lab: "anthropic",
	label: "Max 20x",
	monthlyPriceUsd: 200,
	harnesses: ["Claude Code"],
	families: [opus],
	limits: "weekly cap",
	includedApiCreditUsd: 0,
	allowanceKind: "rate-window",
	thirdPartyHarnessAllowed: false,
	confidence: "primary",
	sourceUrl: "https://example.com/pricing",
	reportedCap: null,
	publishedAllowance: null,
	weeklyShareByFamily: {},
	maxEffortByFamily: {},
	promotionByFamily: {},
};

export function sample(
	start: number,
	end: number,
	apiUsd: number,
): LimitSample {
	return {
		plan: maxPlan,
		from: "2026-10-12T00:00:00Z",
		to: "2026-10-12T06:00:00Z",
		startUsedPercent: start,
		endUsedPercent: end,
		apiUsd,
		apiUsdByFamily: { [opus]: apiUsd },
		host: "mac",
	};
}

export function benchmark(
	effort: "none" | "low" | "max",
	order: number,
): BenchmarkPoint {
	return {
		id: `${opus}-${effort}`,
		family: opus,
		name: "Claude Opus 5.5",
		lab: "anthropic",
		labName: "Anthropic",
		deprecated: false,
		effort,
		effortLabel: effort,
		effortOrder: order,
		score: 40 + order,
		costPerTaskUsd: order,
		tokensPerTask: 1000,
		secondsPerTask: 120,
		inputPricePerMTokUsd: 5,
		outputPricePerMTokUsd: 25,
	};
}

/** The family's value on the plan, which the test expects to be known. */
export function valueOf(
	p: Plan,
	family: FamilyId,
	samples: LimitSample[] = [],
) {
	const value = planValue(p, samples).families.get(family);
	if (!value) throw new Error(`no value for ${family}`);
	return value;
}
