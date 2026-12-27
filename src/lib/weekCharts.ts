import type { ReasoningLevel } from "#/domain/enums";
import type { FamilyId, PlanId } from "#/domain/model";
import type { Recommendation } from "#/domain/recommend";
import type { FitInputs } from "./fit";
import { sameMembers, type ViewSearch } from "./view";

/** The most plans the week puts in the charts; the default view has three too. */
export const MAX_CHARTED_FITS = 3;

/**
 * What the week puts in the charts: the cheapest plans that fit and the models
 * they were sized on. API lines stay on, since the answer weighs the plans
 * against paying per token.
 */
export type ChartPick = {
	/** Cheapest first, at most MAX_CHARTED_FITS. */
	plans: readonly PlanId[];
	/** How many plans fit in all: more than `plans` holds when capped. */
	fitCount: number;
	families: readonly FamilyId[];
	/** Whether the models shown already stay beside them, as they do for a week
	 * on any flagship, which asks for none by name. */
	keepsOthers: boolean;
	/** The week's effort: its points must be drawn for the charts to show what
	 * the answer rests on. Null when no model was priced at it. */
	effort: ReasoningLevel | null;
};

/** What the charts show now. */
export type ChartSelection = {
	plans: readonly PlanId[];
	families: readonly FamilyId[];
	api: boolean;
	/** Efforts the reasoning filter hides. */
	hiddenReasoning: readonly ReasoningLevel[];
};

/** The pick for a week; null when no plan fits, so there is nothing to show. A
 * week that only plans over the budget hold picks the answer among them. */
export function chartPick(
	result: Recommendation,
	{ any, effort }: Pick<FitInputs, "any" | "effort">,
): ChartPick | null {
	if (result.kind !== "ranked") return null;
	const { cheapestOverBudget: over } = result;
	const holding = result.fits.length > 0 || !over ? result.fits : [over];
	if (holding.length === 0) return null;
	const charted = holding.slice(0, MAX_CHARTED_FITS);
	return {
		plans: charted.map((fit) => fit.plan.id),
		fitCount: holding.length,
		families: [...new Set(charted.flatMap((fit) => fit.families))],
		keepsOthers: any,
		effort: result.priced.some((p) => p.effort === effort) ? effort : null,
	};
}

/** Whether the reasoning filter hides the week's effort. */
function hidesEffort({ effort }: ChartPick, shown: ChartSelection): boolean {
	return effort !== null && shown.hiddenReasoning.includes(effort);
}

/** Whether the charts show the pick's models, and only those unless it keeps
 * others. */
function showsModels(
	{ families, keepsOthers }: ChartPick,
	shown: ChartSelection,
): boolean {
	if (!keepsOthers) return sameMembers(families, shown.families);
	const drawn = new Set(shown.families);
	return families.every((family) => drawn.has(family));
}

/** Whether the charts already show what the pick would set. */
export function isPickShown(pick: ChartPick, shown: ChartSelection): boolean {
	return (
		shown.api &&
		!hidesEffort(pick, shown) &&
		sameMembers(pick.plans, shown.plans) &&
		showsModels(pick, shown)
	);
}

/** The URL patch that shows the pick. */
export function pickPatch(
	pick: ChartPick,
	shown: ChartSelection,
): Partial<ViewSearch> {
	const kept = pick.keepsOthers ? shown.families : [];
	const hideReasoning = hidesEffort(pick, shown)
		? shown.hiddenReasoning.filter((effort) => effort !== pick.effort)
		: undefined;
	return {
		plans: [...pick.plans],
		families: [...new Set([...kept, ...pick.families])],
		api: true,
		...(hideReasoning && { hideReasoning }),
	};
}
