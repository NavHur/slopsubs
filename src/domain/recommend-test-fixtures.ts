// Plans, points and workloads for the recommendation tests.

import { Effect } from "effect";
import type { BenchmarkPoint, Effort, FamilyId, Plan } from "./model";
import { recommendPlans, type Workload } from "./recommend";
import { familyId, planId } from "./test-ids";
import { planValue } from "./value";

export const opus = familyId("claude-opus-5-5");
export const fable = familyId("claude-fable-5-2");
export const sonnet = familyId("claude-sonnet-5-5");

export function plan(id: string, overrides: Partial<Plan>): Plan {
	return {
		id: planId(id),
		vendor: "Anthropic",
		lab: "anthropic",
		label: id,
		monthlyPriceUsd: 20,
		harnesses: ["Claude Code"],
		families: [opus],
		limits: "weekly cap",
		allowanceKind: "rate-window",
		includedApiCreditUsd: 0,
		thirdPartyHarnessAllowed: false,
		confidence: "primary",
		sourceUrl: `https://example.com/${id}`,
		reportedCap: null,
		publishedAllowance: null,
		weeklyShareByFamily: {},
		maxEffortByFamily: {},
		promotionByFamily: {},
		...overrides,
	};
}

export function reported(caps: Record<string, number>) {
	return {
		weeklyCapApiUsdByFamily: caps,
		by: "Theo",
		url: "https://example.com/theo",
		basis: "Theo's measurement",
	};
}

/** $20 a month, $300 a week of Opus or Sonnet. */
export const pro = plan("pro", {
	families: [opus, sonnet],
	reportedCap: reported({ [opus]: 300, [sonnet]: 300 }),
});

/**
 * $100 a month, $1,500 a week of Opus and $600 of Fable, which may use half
 * the weekly limit, and $100 of API credit a month.
 */
export const max = plan("max", {
	monthlyPriceUsd: 100,
	families: [opus, sonnet, fable],
	includedApiCreditUsd: 100,
	reportedCap: reported({ [opus]: 1500, [sonnet]: 1500, [fable]: 600 }),
	weeklyShareByFamily: { [fable]: 0.5 },
});

/** $10 a month, but only $6 a week of Opus: it runs out before Pro does. */
export const small = plan("small", {
	monthlyPriceUsd: 10,
	reportedCap: reported({ [opus]: 6 }),
});

/** $40 a month, $300 a week of Opus: a dearer plan that outlasts the small one. */
export const big = plan("big", {
	monthlyPriceUsd: 40,
	reportedCap: reported({ [opus]: 300 }),
});

/** How the shipped data labels and orders each setting a point can take. */
const SETTINGS = {
	high: { idSuffix: "-high", effortLabel: "High", effortOrder: 5 },
	default: { idSuffix: "", effortLabel: "Default", effortOrder: 35 },
};

export function point(
	family: FamilyId,
	costPerTaskUsd: number,
	effort: keyof typeof SETTINGS = "high",
): BenchmarkPoint {
	const { idSuffix, effortLabel, effortOrder } = SETTINGS[effort];
	return {
		id: `${family}${idSuffix}`,
		family,
		name: family,
		lab: "anthropic",
		labName: "Anthropic",
		deprecated: false,
		effort,
		effortLabel,
		effortOrder,
		score: 50,
		costPerTaskUsd,
		tokensPerTask: null,
		secondsPerTask: null,
		inputPricePerMTokUsd: null,
		outputPricePerMTokUsd: null,
	};
}

export const POINTS = [point(opus, 2), point(sonnet, 1), point(fable, 5)];

export function recommend(
	plans: readonly Plan[],
	workload: Workload,
	points: readonly BenchmarkPoint[] = POINTS,
) {
	return Effect.runSync(
		recommendPlans({
			plans: plans.map((p) => planValue(p, [])),
			points,
			workload,
		}),
	);
}

export function apiUsd(apiUsdPerWeek: number, families: FamilyId[]): Workload {
	return {
		models: {
			kind: "chosen",
			weights: families.map((family) => ({ family, weight: 1 })),
		},
		usage: { unit: "apiUsd", apiUsdPerWeek },
		monthlyBudgetUsd: null,
	};
}

export function weighted(
	apiUsdPerWeek: number,
	weights: [FamilyId, number][],
): Workload {
	return {
		models: {
			kind: "chosen",
			weights: weights.map(([family, weight]) => ({ family, weight })),
		},
		usage: { unit: "apiUsd", apiUsdPerWeek },
		monthlyBudgetUsd: null,
	};
}

export function tasks(
	tasksPerWeek: number,
	families: FamilyId[],
	effort: Effort = "high",
): Workload {
	return {
		models: {
			kind: "chosen",
			weights: families.map((family) => ({ family, weight: 1 })),
		},
		usage: { unit: "tasks", tasksPerWeek, effort },
		monthlyBudgetUsd: null,
	};
}

export function ranked(result: ReturnType<typeof recommend>) {
	if (result.kind !== "ranked") throw new Error(`unexpected ${result.kind}`);
	return result;
}
