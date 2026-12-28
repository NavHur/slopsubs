// What the page says of a week, for the tests of its wording.

import type { Recommendation } from "#/domain/recommend";
import type { FitInputs } from "./fit";
import { weekAnswer } from "./weekCopy";

export const BENCHMARK = "Intelligence Index";

/** The answer to a week: what its box and its label say, the whole sentence,
 * and the note. */
export function said(result: Recommendation, inputs: FitInputs) {
	const { name, price, sentence, note } = weekAnswer(result, inputs, BENCHMARK);
	const label = price && `${price.amount} ${price.period}`;
	return { name, label, sentence, note };
}
