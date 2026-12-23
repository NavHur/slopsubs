import type {
	LimitSample,
	Plan,
	PublishedAllowance,
	ReportedCap,
} from "./model";
import { sumOf } from "./sum";

const FULL_GAUGE_PERCENT = 100;

export type PlanCapacity =
	| { kind: "unmeasured" }
	| { kind: "reported"; report: ReportedCap }
	| { kind: "published"; allowance: PublishedAllowance }
	| {
			kind: "measured";
			/** API-equivalent spend that fills the weekly cap once. */
			weeklyCapApiUsd: number;
			sampleCount: number;
			gaugePercentObserved: number;
	  };

/**
 * Extrapolates the weekly cap from every sample recorded for the plan. Without
 * samples, falls back to the vendor's published allowance, then to a reported
 * figure, published by someone else or read off our own gauge by hand.
 */
export function planCapacity(
	plan: Plan,
	samples: readonly LimitSample[],
): PlanCapacity {
	const own = samples.filter((s) => s.plan === plan.id);
	if (own.length === 0) return unsampledCapacity(plan);
	const apiUsd = sumOf(own, (s) => s.apiUsd);
	const gauge = sumOf(own, (s) => s.endUsedPercent - s.startUsedPercent);
	return {
		kind: "measured",
		weeklyCapApiUsd: (apiUsd / gauge) * FULL_GAUGE_PERCENT,
		sampleCount: own.length,
		gaugePercentObserved: gauge,
	};
}

function unsampledCapacity(plan: Plan): PlanCapacity {
	if (plan.publishedAllowance) {
		return { kind: "published", allowance: plan.publishedAllowance };
	}
	const report = plan.reportedCap;
	return report ? { kind: "reported", report } : { kind: "unmeasured" };
}
