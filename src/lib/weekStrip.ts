import { type LadderStep, priceLadder } from "#/domain/ladder";
import type { RankedRecommendation as Ranked } from "#/domain/recommend";
import type { FitUnit } from "./fit";
import { inEntryRange } from "./numberEntry";
import { roundAmount } from "./weekUnit";

/** The weekly amounts a strip spans, on a log scale. */
export type StripScale = { min: number; max: number };

/** Room past where the last plan runs out, to show that nothing covers it. */
const TAIL = 2;
const SMALLEST_MAX = 10;

function powerOfTenBelow(amount: number): number {
	return 10 ** Math.floor(Math.log10(amount));
}

/** The next number with one significant digit: 9,191 is 10,000. */
function roundUp(amount: number): number {
	const unit = powerOfTenBelow(amount);
	return Math.ceil(amount / unit) * unit;
}

/** From 1 to past where the last plan runs out, or further for a week that is
 * smaller or larger than that. */
export function stripScale(amount: number, lastReach: number): StripScale {
	const max = roundUp(Math.max(lastReach * TAIL, SMALLEST_MAX));
	return {
		min: amount < 1 ? powerOfTenBelow(amount) : 1,
		// The handle sets any amount on the strip, so it ends where they do.
		max: inEntryRange(amount > max ? roundUp(amount * TAIL) : max),
	};
}

/** Where an amount sits on the strip, in percent from its left end. */
export function positionOf({ min, max }: StripScale, amount: number): number {
	const share = Math.log(amount / min) / Math.log(max / min);
	return 100 * Math.min(1, Math.max(0, share));
}

/** The round amount at a position on the strip. */
export function amountAt(
	{ min, max }: StripScale,
	position: number,
	unit: FitUnit,
): number {
	return roundAmount(min * (max / min) ** (position / 100), unit);
}

/**
 * The round amount `hundredths` of the strip further on, for a key press.
 * Where that rounds back to the same amount, it is the next round one.
 */
export function steppedAmount(
	scale: StripScale,
	{ amount, unit }: { amount: number; unit: FitUnit },
	hundredths: number,
): number {
	const position = positionOf(scale, amount) + hundredths;
	const target = amountAt(scale, Math.min(100, Math.max(0, position)), unit);
	// Rounding to whole tasks or two digits can land behind a typed amount.
	if ((target - amount) * hundredths > 0) return target;
	const digit = Math.max(
		powerOfTenBelow(amount) / 10,
		unit === "tasks" ? 1 : 0,
	);
	const next = roundAmount(amount + Math.sign(hundredths) * digit, unit);
	return Math.min(scale.max, Math.max(scale.min, next));
}

/** The most ticks with room for their numbers on a phone. */
const MAX_TICKS = 6;

/** The powers of ten on the strip, or every second or third of a long one's. */
export function stripTicks({ min, max }: StripScale): number[] {
	const first = Math.ceil(Math.log10(min));
	const last = Math.floor(Math.log10(max));
	const apart = Math.max(1, Math.ceil((last - first) / (MAX_TICKS - 1)));
	const count = Math.floor((last - first) / apart) + 1;
	return Array.from({ length: count }, (_, i) => 10 ** (first + i * apart));
}

/** A run of the strip with one cheapest way to cover its weeks. */
export type StripSegment = {
	/** The plan; null for paying per token, "none" where no plan is enough. */
	covers: LadderStep["plan"] | "none";
	/** Its ends, in percent of the strip. */
	from: number;
	to: number;
	/** Whether the cap it ends at is an estimate. */
	estimated: boolean;
	/** Whether this week falls in it. */
	current: boolean;
	/** Whether the budget doesn't pay for it. */
	overBudget: boolean;
};

/** Where a run's words go: a part of it, and the end of that they stand at. */
type LabelRoom = { from: number; to: number; side: "start" | "end" };

/** The part of a run that has room for its words: all of it, or the wider side
 * of the week's `handle` where that is in the run. */
export function labelRoom(
	{ from, to }: { from: number; to: number },
	handle: number,
): LabelRoom {
	if (handle < from || handle > to) return { from, to, side: "end" };
	if (handle - from > to - handle) return { from, to: handle, side: "start" };
	return { from: handle, to, side: "end" };
}

/**
 * The steps, with what the budget doesn't pay for marked: a plan dearer than
 * it, and paying per token past the week that costs all of it.
 */
function budgeted(
	ladder: readonly LadderStep<Ranked["reaches"][number]>[],
	{ monthlyBudgetUsd, apiUsdPerMonth }: Ranked,
) {
	const budget = monthlyBudgetUsd ?? Infinity;
	const spent = budget / apiUsdPerMonth;
	let reached = 0;
	return ladder.flatMap((step) => {
		const start = reached;
		reached = step.to;
		if (step.plan)
			return [{ ...step, overBudget: step.plan.monthlyPriceUsd > budget }];
		if (step.to <= spent) return [{ ...step, overBudget: false }];
		const to = Math.max(start, spent);
		const paid = { plan: null, to, cappedBy: null, overBudget: false };
		return [paid, { ...step, overBudget: true }];
	});
}

/** Whether `step` covers this week in the way the recommendation says. */
function holdsWeek(
	step: LadderStep,
	{ fits, cheapestOverBudget, apiCheaper }: Ranked,
): boolean {
	const answer = apiCheaper ? null : (fits.at(0) ?? cheapestOverBudget)?.plan;
	// The step's end is worked out apart from the fit, so allow for rounding.
	return step.plan === answer && step.to >= 1 - 1e-6;
}

/** The largest amount the strip for a recommendation reaches. */
export function stripEnd(result: Ranked, amount: number): number {
	return priceStrip(result, amount).scale.max;
}

/** The strip for a recommendation: what covers each size of week for least.
 * It is drawn to `held` instead of its own scale while one is given. */
export function priceStrip(
	result: Ranked,
	amount: number,
	held: StripScale | null = null,
) {
	const ladder = budgeted(
		priceLadder(result.reaches, result.apiUsdPerMonth),
		result,
	);
	const lastReach = (ladder.at(-1)?.to ?? 0) * amount;
	const scale = held ?? stripScale(amount, lastReach);
	const now = ladder.findIndex((step) => holdsWeek(step, result));
	let from = 0;
	const segments = ladder.map((step, i): StripSegment => {
		const start = from;
		from = positionOf(scale, step.to * amount);
		return {
			covers: step.plan,
			from: start,
			to: from,
			estimated: step.cappedBy?.basis === "estimated",
			current: i === now,
			overBudget: step.overBudget,
		};
	});
	segments.push({
		covers: "none",
		from,
		to: 100,
		estimated: false,
		current: now === -1,
		overBudget: false,
	});
	return { scale, segments: segments.filter((s) => s.to > s.from) };
}
