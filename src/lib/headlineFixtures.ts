// What the page says of a week over the compared plans, for the tests of its
// wording.

import type { Plan } from "#/domain/model";
import { max, opus, pro, recommend } from "#/domain/recommend-test-fixtures";
import { type FitSearch, fitInputs, fitWorkload } from "./fit";
import { lineupColumns } from "./lineup";
import { headline } from "./lineupCopy";

export const BENCHMARK = "Intelligence Index";

type Catalog = {
	/** All the plans there are; `pro` and `max` unless told. */
	plans?: readonly Plan[];
	/** The ones the visitor compares; every one unless told. */
	compared?: readonly Plan[];
	showsApi?: boolean;
	points?: Parameters<typeof recommend>[2];
};

/** A week of Opus unless it names other models, how those plans do on it, and
 * what the page says. */
export function said(
	fit: FitSearch,
	{
		plans = [pro, max],
		compared = plans,
		showsApi = true,
		points,
	}: Catalog = {},
) {
	const inputs = fitInputs({ among: [opus], ...fit });
	const result = recommend(plans, fitWorkload(inputs), points);
	const columns = lineupColumns(compared, result);
	const benchmarkName = BENCHMARK;
	return {
		inputs,
		result,
		columns,
		...headline(result, { columns, inputs, showsApi, benchmarkName }),
	};
}
