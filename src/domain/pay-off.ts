import type { PlanValue } from "./value";

/** The usage multiples at which a plan costs no more than paying per token. */
type PayOffRange = { from: number; to: number };

/** A plan whose cap ends at its price's worth of usage ties; it never saves. */
const TIE_MARGIN = 1e-9;

/** Each plan's range: from its price's worth of API usage to where its cap runs out. */
export function payOffRanges(
	plans: readonly PlanValue[],
	fitsAt: (plan: PlanValue, scale: number) => boolean,
	apiUsdPerMonth: number,
): PayOffRange[] {
	return plans.flatMap((p) => {
		const from = p.plan.monthlyPriceUsd / apiUsdPerMonth;
		if (!Number.isFinite(from)) return [];
		const to = largestFittingScale(
			(scale) => fitsAt(p, scale),
			Math.max(MAX_SCALE, 2 * from),
		);
		return to > from * (1 + TIE_MARGIN) ? [{ from, to }] : [];
	});
}

const MAX_SCALE = 2 ** 40;
const BISECTIONS = 60;

/**
 * The most the week can grow and still fit: a plan fits up to some multiple of
 * it. Infinity once a probe that fits reaches `limit`; -Infinity if it never fits.
 */
function largestFittingScale(
	fitsAt: (scale: number) => boolean,
	limit: number,
): number {
	if (!fitsAt(0)) return -Infinity;
	let lo = 0;
	let hi = 1;
	while (fitsAt(hi)) {
		if (hi >= limit) return Infinity;
		lo = hi;
		hi *= 2;
	}
	return bisectFit(fitsAt, lo, hi);
}

/** The edge between a scale that fits and one that doesn't, from above. */
function bisectFit(
	fitsAt: (scale: number) => boolean,
	fits: number,
	short: number,
): number {
	let lo = fits;
	let hi = short;
	for (let step = 0; step < BISECTIONS; step++) {
		const mid = (lo + hi) / 2;
		if (fitsAt(mid)) lo = mid;
		else hi = mid;
	}
	return hi;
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
	return apiCheaper ? nextPayOff(ranges) : payOffStart(ranges);
}

function nextPayOff(ranges: readonly PayOffRange[]): number | null {
	const starts = ranges.map((r) => r.from).filter((from) => from > 1);
	return starts.length > 0 ? Math.min(...starts) : null;
}

/** Where the unbroken run of plans paying off that holds scale 1 begins. */
function payOffStart(ranges: readonly PayOffRange[]): number | null {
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
