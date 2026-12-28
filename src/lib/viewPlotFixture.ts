// What the charts draw for a view on its own, for the tests of the charts.

import { plans } from "#/data";
import type { Plan } from "#/domain/model";
import { COVERED_FAMILIES, frontierTier } from "./families";
import { fitInputs } from "./fit";
import { AUTO, DEFAULT_PLANS } from "./linkedPicks";
import { type Compared, pagePlot } from "./pagePlot";
import { drawnFamilies } from "./picks";
import type { ViewSearch } from "./view";

const FRONTIER = COVERED_FAMILIES.filter(
	(family) => frontierTier(family) !== null,
);

/** The plans and models a view compares. One that leaves them to the page gets
 * three plans and the frontier's models, which draw every kind of line. */
export function comparedIn({ plans: picks, families, fit }: ViewSearch) {
	const picked = new Set(picks === AUTO ? DEFAULT_PLANS : picks);
	const models = fit ? fitInputs(fit).models : FRONTIER;
	return {
		plans: plans.map(({ id }) => id).filter((id) => picked.has(id)),
		families: drawnFamilies(families, { models }),
	} satisfies Compared;
}

/** What the charts draw for a view, at the data's prices unless told. */
export function viewPlot(view: ViewSearch, priced?: readonly Plan[]) {
	return pagePlot(view, comparedIn(view), priced);
}
