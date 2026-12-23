import { Brand } from "effect";

export type PrintedScore = number & Brand.Brand<"PrintedScore">;
const toPrintedScore = Brand.nominal<PrintedScore>();

/** A number rounded to `digits` decimals; null where there is none. */
export function roundedOrNull(
	value: number | null | undefined,
	digits: number,
): number | null {
	return value === null || value === undefined
		? null
		: Number(value.toFixed(digits));
}

/** The decimals every benchmark score is printed at, on the site and in
 * refresh summaries; Elo-like scores in the thousands too. */
export const SCORE_DECIMALS = 1;

/** A score as printed. `toFixed` rounds the stored binary value, so 31.65,
 * stored as 31.6499…, prints 31.6, where `Math.round(316.5)` would give 31.7. */
export function printedScore(score: number): PrintedScore {
	const rounded = Number(score.toFixed(SCORE_DECIMALS));
	return toPrintedScore(rounded === 0 ? 0 : rounded);
}

/** How far one printed score is from another, without the float error of
 * subtracting them: 70.1 - 70 is 0.0999…, this is 0.1. */
export function printedScoreGap(from: PrintedScore, to: PrintedScore): number {
	const scale = 10 ** SCORE_DECIMALS;
	return Math.round((to - from) * scale) / scale;
}
