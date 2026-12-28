import { leaderboards, samples } from "#/data";
import { BENCHMARK_IDS, type BenchmarkId } from "#/domain/enums";
import type { Effort, FamilyId, Plan } from "#/domain/model";
import { isPlottable, type PlanValue, planValue } from "#/domain/value";
import { BENCHMARK_VIEWS } from "./benchmarks";
import { familyName } from "./families";
import type { Drawn } from "./pagePlot";
import { requireValue } from "./requireValue";

/** The families a benchmark scores, each with the efforts it has both a score
 * and a cost at: none for a family without a cost. */
type Scored = ReadonlyMap<FamilyId, readonly Effort[]>;

/** What decides whether a chart can draw a model: the benchmark's scores and
 * costs, the picked plans, and the efforts left out of the charts. */
export type Coverage = {
	benchmarkName: string;
	scored: Scored;
	plans: readonly PlanValue[];
	hiddenEfforts: readonly Effort[];
};

function scoredOn(id: BenchmarkId): Scored {
	const points = leaderboards[id].models.filter((m) => m.score !== null);
	const byFamily = Map.groupBy(points, (point) => point.family);
	return new Map(
		[...byFamily].map(([family, scored]) => [
			family,
			scored.filter(isPlottable).map((point) => point.effort),
		]),
	);
}

// Built once per leaderboard, not per render or row.
const SCORED = new Map(BENCHMARK_IDS.map((id) => [id, scoredOn(id)]));

/** What the charts can draw on a benchmark with these plans picked. */
export function chartCoverage(
	id: BenchmarkId,
	picked: readonly Plan[],
	hiddenEfforts: readonly Effort[],
): Coverage {
	return {
		benchmarkName: BENCHMARK_VIEWS[id].tabLabel,
		scored: requireValue(SCORED.get(id), `coverage of ${id}`),
		plans: picked.map((plan) => planValue(plan, samples)),
		hiddenEfforts,
	};
}

/** Why the charts draw nothing for a model; null for one they can draw. */
export function undrawnReason(
	coverage: Coverage,
	family: FamilyId,
): string | null {
	const { benchmarkName, scored } = coverage;
	const efforts = scored.get(family);
	if (!efforts) return `No ${benchmarkName} score`;
	if (efforts.length === 0) return `No ${benchmarkName} cost`;
	return planReason(coverage, family, efforts);
}

/** Why none of the picked plans draws a model the benchmark has costs for at
 * these efforts. */
function planReason(
	{ benchmarkName, plans, hiddenEfforts }: Coverage,
	family: FamilyId,
	efforts: readonly Effort[],
): string | null {
	const including = plans.filter(({ plan }) => plan.families.includes(family));
	if (including.length === 0) return "Not in the picked plans";
	const capped = including.filter(({ families }) => families.has(family));
	if (capped.length === 0) return "No known cap on the picked plans";
	const served = efforts.filter((effort) =>
		capped.some((value) => value.serves(family, effort)),
	);
	if (served.length === 0)
		return `No ${benchmarkName} score at an effort the picked plans run`;
	const hidden = new Set(hiddenEfforts);
	return served.every((effort) => hidden.has(effort))
		? "Every effort hidden"
		: null;
}

/** Why a chart that draws other plans has no line for this one. */
function undrawnPlanReason(
	{ plan, families }: PlanValue,
	picked: readonly FamilyId[],
): string {
	const covered = new Set(plan.families);
	const run = picked.filter((family) => covered.has(family));
	if (run.length === 0) return "Can't run any picked model";
	return run.some((family) => families.has(family))
		? "Nothing to draw"
		: "No known cap";
}

/** A line for each reason, with the names of what it holds for. */
function reasonLines<Item>(
	items: readonly Item[],
	reasonFor: (item: Item) => string,
	nameOf: (item: Item) => string,
): string[] {
	return [...Map.groupBy(items, reasonFor)].map(
		([reason, alike]) => `${reason}: ${alike.map(nameOf).join(", ")}.`,
	);
}

/** The picked plans and models that the open chart leaves out, a line for each
 * reason. When it draws nothing, the models' reasons are about the plans too,
 * and the chart itself says when time is all that they lack. */
export function undrawnLines(
	coverage: Coverage,
	picked: readonly FamilyId[],
	drawn: Drawn,
): string[] {
	const untimed = `No time per task on ${coverage.benchmarkName}`;
	const plans =
		drawn.families.size === 0
			? []
			: coverage.plans.filter(({ plan }) => !drawn.pricings.has(plan.id));
	return [
		...reasonLines(
			plans,
			(value) => undrawnPlanReason(value, picked),
			({ plan }) => plan.label,
		),
		...reasonLines(
			picked.filter(
				(family) =>
					!drawn.families.has(family) &&
					(drawn.families.size > 0 || undrawnReason(coverage, family) !== null),
			),
			(family) => undrawnReason(coverage, family) ?? untimed,
			familyName,
		),
	];
}
