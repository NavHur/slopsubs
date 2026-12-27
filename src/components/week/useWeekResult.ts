import { Effect } from "effect";
import { useMemo } from "react";
import { leaderboards } from "#/data";
import type { BenchmarkId } from "#/domain/enums";
import { recommendPlans } from "#/domain/recommend";
import type { PlanValue } from "#/domain/value";
import { type FitInputs, fitWorkload } from "#/lib/fit";

/** How every plan does on the week. */
export function useWeekResult({
	benchmark,
	plans,
	inputs,
}: {
	benchmark: BenchmarkId;
	plans: readonly PlanValue[];
	inputs: FitInputs;
}) {
	const { models: points } = leaderboards[benchmark];
	return useMemo(
		() =>
			Effect.runSync(
				recommendPlans({ plans, points, workload: fitWorkload(inputs) }),
			),
		[points, plans, inputs],
	);
}
