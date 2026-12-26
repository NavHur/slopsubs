import type { Plan } from "./model";

/** A plan, and how many weeks like this one it covers. */
export type PlanReach = { plan: Plan; weeks: number };

/** Sorts plans cheapest first; at one price, the one that covers more leads. */
export function byPrice(a: PlanReach, b: PlanReach): number {
	return a.plan.monthlyPriceUsd - b.plan.monthlyPriceUsd || b.weeks - a.weeks;
}

/** The usage multiples at which a plan costs no more than paying per token. */
type PayOffRange = { from: number; to: number };

/** A plan whose cap ends at its price's worth of usage ties; it never saves. */
const TIE_MARGIN = 1e-9;

/** The multiple of this week's usage that costs the plan's price per token. */
export function payOffStart(plan: Plan, apiUsdPerMonth: number): number {
	return plan.monthlyPriceUsd / apiUsdPerMonth;
}

/** Whether the plan covers enough past its price's worth of usage to save. */
export function paysOff(reach: PlanReach, apiUsdPerMonth: number): boolean {
	const from = payOffStart(reach.plan, apiUsdPerMonth);
	return Number.isFinite(from) && reach.weeks > from * (1 + TIE_MARGIN);
}

/** Each plan's range: from its price's worth of API usage to where its cap runs out. */
export function payOffRanges(
	reaches: readonly PlanReach[],
	apiUsdPerMonth: number,
): PayOffRange[] {
	return reaches
		.filter((reach) => paysOff(reach, apiUsdPerMonth))
		.map(({ plan, weeks }) => ({
			from: payOffStart(plan, apiUsdPerMonth),
			to: weeks,
		}));
}

/**
 * The edge of the run of usage around this week's (scale 1) that the cheaper
 * side holds: the next scale where a plan starts to pay off if paying per
 * token is cheaper now, else the scale below which paying per token wins.
 */
export function breakEvenScale({
	ranges,
	apiCheaper,
}: {
	ranges: readonly PayOffRange[];
	apiCheaper: boolean;
}): number | null {
	if (ranges.length === 0) return null;
	return apiCheaper ? nextPayOff(ranges) : runStart(ranges);
}

function nextPayOff(ranges: readonly PayOffRange[]): number | null {
	const starts = ranges.map((r) => r.from).filter((from) => from > 1);
	return starts.length > 0 ? Math.min(...starts) : null;
}

/** Where the unbroken run of plans paying off that holds scale 1 begins. */
function runStart(ranges: readonly PayOffRange[]): number | null {
	let start = 1;
	for (let next = lowestReaching(ranges, 1); next < start;) {
		start = next;
		next = lowestReaching(ranges, start);
	}
	return start > 0 ? start : null;
}

function lowestReaching(ranges: readonly PayOffRange[], at: number): number {
	return Math.min(at, ...ranges.filter((r) => r.to >= at).map((r) => r.from));
}
