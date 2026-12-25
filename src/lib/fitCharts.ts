import type { ReasoningLevel } from "#/domain/enums";
import type { FamilyId, PlanId } from "#/domain/model";
import type { Recommendation } from "#/domain/recommend";
import type { FitInputs } from "./fit";
import { sameMembers, type ViewSearch } from "./view";

/** The most plans the result checks at once; the default view checks three too. */
export const MAX_CHARTED_FITS = 3;

/**
 * What "Show these in the charts" puts in the charts: the cheapest plans that
 * fit and the models the visitor chose. API lines stay on, since the verdict
 * weighs the plans against paying per token.
 */
export type ChartPick = {
	/** Cheapest first, at most MAX_CHARTED_FITS. */
	plans: readonly PlanId[];
	/** How many plans fit in all: more than `plans` holds when capped. */
	fitCount: number;
	/** "Any flagship" keeps the visible models, including plan defaults. */
	families: readonly FamilyId[] | "kept";
	/** The answered effort: its lines must be drawn for the verdict to hold.
	 * Null when no model was priced at it. */
	effort: ReasoningLevel | null;
};

/** What the charts show now, as the side panel reads it. */
export type ChartSelection = {
	plans: readonly PlanId[];
	families: readonly FamilyId[];
	api: boolean;
	/** Efforts the reasoning filter hides. */
	hiddenReasoning: readonly ReasoningLevel[];
};

/** The pick for a quiz result; null when no plan fits, so there is nothing to show. */
export function chartPick(
	result: Recommendation,
	inputs: Pick<FitInputs, "any" | "models" | "effort">,
): ChartPick | null {
	if (result.kind !== "ranked" || result.fits.length === 0) return null;
	return {
		plans: result.fits.slice(0, MAX_CHARTED_FITS).map((fit) => fit.plan.id),
		fitCount: result.fits.length,
		families: inputs.any ? "kept" : inputs.models,
		effort: result.priced.some((p) => p.effort === inputs.effort)
			? inputs.effort
			: null,
	};
}

/** Whether the reasoning filter hides the answered effort. */
function hidesEffort({ effort }: ChartPick, shown: ChartSelection): boolean {
	return effort !== null && shown.hiddenReasoning.includes(effort);
}

/** Whether the charts already show what the pick would set. */
export function isPickShown(pick: ChartPick, shown: ChartSelection): boolean {
	return (
		shown.api &&
		!hidesEffort(pick, shown) &&
		sameMembers(pick.plans, shown.plans) &&
		(pick.families === "kept" || sameMembers(pick.families, shown.families))
	);
}

/** The URL patch that shows the pick, written like the side panel's own. */
export function pickPatch(
	pick: ChartPick,
	shown: ChartSelection,
): Partial<ViewSearch> {
	const families = pick.families === "kept" ? shown.families : pick.families;
	const hideReasoning = hidesEffort(pick, shown)
		? shown.hiddenReasoning.filter((effort) => effort !== pick.effort)
		: undefined;
	return {
		plans: [...pick.plans],
		families: [...families],
		api: true,
		...(hideReasoning && { hideReasoning }),
	};
}
