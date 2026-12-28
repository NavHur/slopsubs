// What a link says about the plans and models: its own lists, or that the week
// picks them. Older links that set the charts keep the defaults they drew.

import { plans } from "#/data";
import type { FamilyId } from "#/domain/model";
import { COVERED_FAMILIES, frontierTier } from "./families";
import { fitInputs, type FitSearch, modelsPatch, OPENING_FIT } from "./fit";
import { sameMembers } from "./selections";

/** What a link has in place of a list when the week picks. */
export const AUTO = "auto";

/** IDs picked by hand, or `auto`: for plans, the ones the page picks for the
 * week; for the charts' models, the week's own. */
export type Picks = typeof AUTO | string[];

/** The parts of a link that say what the charts draw, and the week. */
type LinkedCharts = {
	plans?: Picks | undefined;
	families?: Picks | undefined;
	fit?: FitSearch | undefined;
	benchmark: string;
	scale: string;
	pareto: boolean;
	api: boolean;
	promos: boolean;
	labels: boolean;
	chart?: string | undefined;
	pin?: string | undefined;
	camera?: string | undefined;
	hideReasoning?: readonly string[] | undefined;
};

/** What the charts start with. */
export const CHART_DEFAULTS = {
	benchmark: "intelligence",
	scale: "log",
	pareto: false,
	api: true,
	promos: true,
	labels: true,
} as const;

/** The plans such a link drew when it named none: three harnesses' headline
 * tiers. */
export const DEFAULT_PLANS: readonly string[] = [
	"claude-max-20x",
	"chatgpt-pro-200",
	"opencode-go",
];

/** Labs whose plans are bought for every model they serve, so such a link drew
 * all of a picked plan's models: Muse Code's sit outside the frontier. */
const LABS_SHOWING_ALL_PLAN_MODELS = new Set(["meta"]);

/** The models such a link drew when it named none: the frontier, and those that
 * its plans turned on. */
function defaultFamilies(planIds: readonly string[]): FamilyId[] {
	const picked = new Set(planIds);
	const shown = new Set(
		plans
			.filter(
				({ id, lab }) =>
					picked.has(id) && LABS_SHOWING_ALL_PLAN_MODELS.has(lab),
			)
			.flatMap((plan) => plan.families),
	);
	return COVERED_FAMILIES.filter(
		(family) => frontierTier(family) !== null || shown.has(family),
	);
}

/** Whether a week of tasks named the benchmark, which the charts then share. */
function countsTasks({ fit }: LinkedCharts): boolean {
	return fit?.unit === "tasks";
}

/** Whether a link sets the charts in any way, and not just the week. */
export function setsCharts(link: LinkedCharts): boolean {
	const { plans: named, families, pin, camera, hideReasoning, chart } = link;
	return (
		[named, families, pin, camera, hideReasoning].some(
			(value) => value !== undefined,
		) ||
		(chart !== undefined && chart !== "plan-fit") ||
		link.scale !== CHART_DEFAULTS.scale ||
		link.pareto !== CHART_DEFAULTS.pareto ||
		link.api !== CHART_DEFAULTS.api ||
		link.labels !== CHART_DEFAULTS.labels ||
		// A week in the link is sized by them too, so they may be about that.
		(link.promos !== CHART_DEFAULTS.promos && link.fit === undefined) ||
		(link.benchmark !== CHART_DEFAULTS.benchmark && !countsTasks(link))
	);
}

/** What the page starts from: every pick settled. */
type SettledPicks = {
	plans: Picks;
	families: Picks;
	fit: FitSearch | undefined;
};

/** The lists of a link that names its models: they become the week's, unless
 * its week already names others. */
function sharedModels(
	families: string[],
	fit: FitSearch | undefined,
): Pick<SettledPicks, "families" | "fit"> {
	const named = COVERED_FAMILIES.filter((family) => families.includes(family));
	if (!fit)
		return { families: AUTO, fit: { ...OPENING_FIT, ...modelsPatch(named) } };
	return sameMembers(named, fitInputs(fit).models)
		? { families: AUTO, fit }
		: { families, fit };
}

/** The plans and models a link opens with, and its week. */
export function settledPicks(link: LinkedCharts): SettledPicks {
	const { plans: named, families, fit } = link;
	const isOld = named !== AUTO && families !== AUTO && setsCharts(link);
	const picked = named ?? (isOld ? [...DEFAULT_PLANS] : AUTO);
	const drawn = families ?? (isOld ? defaultFamilies([picked].flat()) : AUTO);
	return drawn === AUTO
		? { plans: picked, families: AUTO, fit }
		: { plans: picked, ...sharedModels(drawn, fit) };
}
