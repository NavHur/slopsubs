import * as Record from "effect/Record";
import type {
	LimitSample,
	Plan,
	PublishedAllowance,
	ReportedCap,
} from "./model";
import { sumOf } from "./sum";

const FULL_GAUGE_PERCENT = 100;

/** API-equivalent spend on each model that fills a weekly cap once. */
export type CapsByFamily = ReportedCap["weeklyCapApiUsdByFamily"];

export type PlanCapacity =
	| { kind: "unmeasured" }
	| { kind: "reported"; report: ReportedCap }
	| { kind: "published"; allowance: PublishedAllowance }
	| {
			kind: "measured";
			weeklyCapApiUsdByFamily: CapsByFamily;
			sampleCount: number;
			gaugePercentObserved: number;
	  };

/**
 * Measures the weekly cap from every sample recorded for the plan. Without
 * samples, falls back to the vendor's published allowance, then to a reported
 * figure, published by someone else or read off our own gauge by hand.
 */
export function planCapacity(
	plan: Plan,
	samples: readonly LimitSample[],
): PlanCapacity {
	const own = samples.filter((s) => s.plan === plan.id);
	if (own.length === 0) return unsampledCapacity(plan);
	const gauge = sumOf(own, (s) => s.endUsedPercent - s.startUsedPercent);
	return {
		kind: "measured",
		weeklyCapApiUsdByFamily: plan.reportedCap
			? calibratedCaps(plan.id, plan.reportedCap, own, gauge)
			: pooledCaps(plan, own, gauge),
		sampleCount: own.length,
		gaugePercentObserved: gauge,
	};
}

/**
 * The reported caps, all scaled by one factor so that together they explain
 * the gauge the samples used. A sample can't say how fast each model fills
 * the gauge, so the caps keep their reported ratios.
 */
function calibratedCaps(
	planId: Plan["id"],
	{ weeklyCapApiUsdByFamily: reported }: ReportedCap,
	samples: readonly LimitSample[],
	gaugePercent: number,
) {
	const caps = new Map<string, number>(Record.toEntries(reported));
	const spends = samples.flatMap((s) => Object.entries(s.apiUsdByFamily));
	const expectedPercent = sumOf(spends, ([family, apiUsd]) => {
		const cap = caps.get(family);
		if (cap === undefined)
			throw new Error(
				`${planId} has a usage sample with spend on ${family}, which its reported cap gives no rate for`,
			);
		return (apiUsd / cap) * FULL_GAUGE_PERCENT;
	});
	const scale = expectedPercent / gaugePercent;
	return Record.map(reported, (cap) => cap * scale);
}

/** One cap for every listed model, when nothing says how their rates differ. */
function pooledCaps(
	plan: Plan,
	samples: readonly LimitSample[],
	gaugePercent: number,
) {
	const cap =
		(sumOf(samples, (s) => s.apiUsd) / gaugePercent) * FULL_GAUGE_PERCENT;
	return Record.fromEntries(
		plan.families.map((family) => [family, cap] as const),
	);
}

function unsampledCapacity(plan: Plan): PlanCapacity {
	if (plan.publishedAllowance) {
		return { kind: "published", allowance: plan.publishedAllowance };
	}
	const report = plan.reportedCap;
	return report ? { kind: "reported", report } : { kind: "unmeasured" };
}

/** Each model's whole weekly cap on the plan's one gauge; null when the plan's
 * models share no gauge. */
export function gaugeCaps(capacity: PlanCapacity): CapsByFamily | null {
	switch (capacity.kind) {
		case "reported":
			return capacity.report.weeklyCapApiUsdByFamily;
		case "measured":
			return capacity.weeklyCapApiUsdByFamily;
		case "published":
		case "unmeasured":
			return null;
		default:
			return capacity satisfies never;
	}
}
