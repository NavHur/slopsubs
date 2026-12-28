import { priceLadder } from "#/domain/ladder";
import type { RankedRecommendation as Ranked } from "#/domain/recommend";
import type { FitUnit } from "./fit";
import { inEntryRange } from "./numberEntry";
import { roundAmount } from "./weekUnit";

/** The weekly amounts the slider spans, on a log scale. */
export type SliderScale = { min: number; max: number };

/** Room past where the last plan runs out, for weeks that none holds. */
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
export function sliderScale(amount: number, lastReach: number): SliderScale {
	const max = roundUp(Math.max(lastReach * TAIL, SMALLEST_MAX));
	return {
		min: amount < 1 ? powerOfTenBelow(amount) : 1,
		// The slider sets any amount on its scale, so that ends where they do.
		max: inEntryRange(amount > max ? roundUp(amount * TAIL) : max),
	};
}

/** Where an amount sits on the slider, in percent from its left end. */
export function positionOf({ min, max }: SliderScale, amount: number): number {
	const share = Math.log(amount / min) / Math.log(max / min);
	return 100 * Math.min(1, Math.max(0, share));
}

/** The round amount at a position on the slider. */
export function amountAt(
	{ min, max }: SliderScale,
	position: number,
	unit: FitUnit,
): number {
	return roundAmount(min * (max / min) ** (position / 100), unit);
}

/**
 * The round amount `hundredths` of the slider further on, for a key press.
 * Where that rounds back to the same amount, it is the next round one.
 */
export function steppedAmount(
	scale: SliderScale,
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

/** The slider for a recommendation, and the places on it where the answer
 * changes. It keeps the `held` scale, while one is given. */
export function weekSlider(
	{ reaches, apiUsdPerMonth }: Pick<Ranked, "reaches" | "apiUsdPerMonth">,
	amount: number,
	held: SliderScale | null = null,
) {
	const edges = priceLadder(reaches, apiUsdPerMonth).map(
		({ to }) => to * amount,
	);
	const scale = held ?? sliderScale(amount, edges.at(-1) ?? 0);
	const changes = edges
		.map((edge) => positionOf(scale, edge))
		.filter((place) => place > 0 && place < 100);
	return { scale, changes };
}
