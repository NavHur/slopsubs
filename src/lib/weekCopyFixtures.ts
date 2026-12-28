// What the page says of a week, for the tests of its wording.

import type { Recommendation } from "#/domain/recommend";
import type { FitInputs } from "./fit";
import { weekAnswer } from "./weekCopy";

export const BENCHMARK = "Intelligence Index";

/** The answer to a week: the whole sentence its name begins, and the note. */
export function said(result: Recommendation, inputs: FitInputs) {
	const { name, sentence, note } = weekAnswer(result, inputs, BENCHMARK);
	const { lead, stressed, tail } = sentence;
	return { headline: `${name} ${lead}${stressed}${tail}`, note };
}
