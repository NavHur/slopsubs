// Holds AA's figures against slopalytics' before the catalog merge takes them.

import { Data, Effect } from "effect";
import type { AaModel } from "./aa-site";
import type { SlopaPoint } from "./catalog";
import { roundedOrNull } from "./rounding";

export class CatalogMismatch extends Data.TaggedError("CatalogMismatch")<{
	message: string;
}> {}

/** Two sources rounding to one decimal still agree within this. */
const SCORE_TOLERANCE = 0.06;

/** The largest score gap a published AA regrade can explain. */
const SCORE_DRIFT_LIMIT = 1.5;

/** A gap under a tenth of a cent per million tokens can't move the cost chart. */
const PRICE_TOLERANCE = 0.001;

/** Whether two prices differ by more than rounding noise. */
function priceDiffers(ours: number | null, theirs: number | null) {
	return (
		ours !== null &&
		theirs !== null &&
		Math.abs(ours - theirs) > PRICE_TOLERANCE
	);
}

/** Whether two scores agree within rounding. */
function scoresAgree(a: number, b: number) {
	return Math.abs(a - b) <= SCORE_TOLERANCE;
}

export type ScoreCheck = {
	allowScoreDrift: boolean;
	accepted: number | null;
	/** Whether a plan covers the point, so its score reaches the site. */
	covered: boolean;
};

/** The warning for a score gap the import tolerates, or null when it must
 * stop. A point no plan covers never reaches the site, so any gap is only a
 * warning. Otherwise the gap stays within SCORE_DRIFT_LIMIT and is AA rounding
 * to the shipped score (slopalytics lags AA) or, with drift allowed, an AA
 * regrade. */
function toleratedGap(
	id: string,
	slopaScore: number,
	aaScore: number,
	{ allowScoreDrift, accepted, covered }: ScoreCheck,
): string | null {
	if (!covered)
		return `${id}: AA index ${aaScore}, slopalytics ${slopaScore}; no plan covers it, so using AA`;
	const withinDrift = Math.abs(aaScore - slopaScore) <= SCORE_DRIFT_LIMIT;
	const matchesAccepted =
		accepted !== null && roundedOrNull(aaScore, 2) === accepted;
	if (withinDrift && matchesAccepted)
		return `${id}: slopalytics still scores ${slopaScore}; keeping AA's accepted ${accepted}`;
	if (allowScoreDrift && withinDrift)
		return `${id}: AA regraded ${slopaScore} to ${aaScore}; using AA`;
	return null;
}

/** Fails when the two sources disagree on a point's Intelligence Index,
 * unless the gap is one `toleratedGap` accepts. */
export const checkScore = Effect.fnUntraced(function* (
	label: string,
	{ score }: SlopaPoint,
	aaScore: number | null,
	warnings: string[],
	scoreCheck: ScoreCheck,
) {
	if (score === null) return;
	if (aaScore === null)
		yield* new CatalogMismatch({
			message: `${label}: slopalytics scores ${score}, AA has no index`,
		});
	else if (!scoresAgree(aaScore, score))
		yield* checkGap(label, { slopa: score, aa: aaScore }, warnings, scoreCheck);
});

const checkGap = Effect.fnUntraced(function* (
	label: string,
	{ slopa, aa }: { slopa: number; aa: number },
	warnings: string[],
	scoreCheck: ScoreCheck,
) {
	const warning = toleratedGap(label, slopa, aa, scoreCheck);
	if (warning === null)
		yield* new CatalogMismatch({
			message: `${label}: AA index ${aa}, slopalytics ${slopa}`,
		});
	else warnings.push(warning);
});

/** One warning per price AA and slopalytics disagree on. */
export function priceWarnings(
	label: string,
	point: SlopaPoint,
	aa: AaModel,
): string[] {
	const prices: [string, number | null, number | null][] = [
		["input", point.inputPricePerMTokUsd, aa.price1mInputTokens],
		["output", point.outputPricePerMTokUsd, aa.price1mOutputTokens],
	];
	return prices
		.filter(([, ours, theirs]) => priceDiffers(ours, theirs))
		.map(
			([field, ours, theirs]) =>
				`${label}: ${field} $${ours}/MTok on slopalytics, $${theirs} on AA; using AA`,
		);
}
