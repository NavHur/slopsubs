import {
	buildSeries,
	type PricingId,
	type PricingStyle,
	pricingStyles,
	type Series,
} from "#/components/chart/series";
import { leaderboards, plans, samples } from "#/data";
import type { FamilyId, PlanId } from "#/domain/model";
import {
	type CostRow,
	type PlanTasks,
	rankedCost,
	tasksPerWeek,
} from "#/domain/ranges";
import { isTimed } from "#/domain/tradeoffs";
import { valueLines } from "#/domain/value";
import { BENCHMARK_VIEWS } from "./benchmarks";
import {
	type ChartSectionId,
	type ChartView,
	hiddenReasoning,
	type ReasoningLevel,
	selectedFamilies,
	selectedPlans,
} from "./view";

/** The sections that plot the view's points; "Which plan fits" does not. */
export type PlottedChart = Exclude<ChartSectionId, "plan-fit">;

/** Why each chart draws nothing, or null for a chart that draws. */
export type EmptyCharts = Record<PlottedChart, string | null>;

/** What the page's charts draw for one view; see the glossary's Page plot. */
export type PagePlot = {
	checkedPlans: readonly PlanId[];
	shownFamilies: readonly FamilyId[];
	hiddenEfforts: readonly ReasoningLevel[];
	/** The plan lines and their API lines, styled as every chart draws them. */
	series: readonly Series[];
	/** How each pricing on the page draws, for the side panel and the keys. */
	pricings: ReadonlyMap<PricingId, PricingStyle>;
	planTasks: readonly PlanTasks[];
	costRows: readonly CostRow[];
	empty: EmptyCharts;
};

/** With no plan checked there is no plan line, and so no API line either:
 * the fix is a plan, not a model or the API toggle. */
function nothingToPlot(plansChecked: boolean): string {
	return plansChecked
		? "Nothing to plot. Pick a model, or measure a plan."
		: "Nothing to plot. Check a plan to compare it with API prices.";
}

/** API prices alone cannot fill the ranking, so it asks for a plan or a model. */
function nothingToRank(plansChecked: boolean): string {
	return plansChecked
		? "Nothing to rank. Pick a model, or measure a plan."
		: "Check a plan to rank its costs.";
}

function nothingTimed(view: ChartView): string {
	const { tabLabel } = BENCHMARK_VIEWS[view.benchmark];
	return `No plotted model has a time per task on ${tabLabel}. Pick another benchmark to weigh time too.`;
}

const NO_KNOWN_CAP = "No selected plan has a known cap for these models.";

function emptyCharts(
	view: ChartView,
	plot: Omit<PagePlot, "empty">,
): EmptyCharts {
	const plansChecked = plot.checkedPlans.length > 0;
	const plotted = plot.series.length > 0;
	const unless = (draws: boolean, reason: string) => (draws ? null : reason);
	return {
		"cost-vs-score": unless(plotted, nothingToPlot(plansChecked)),
		tradeoffs: plotted
			? unless(
					plot.series.some((s) => s.points.some(isTimed)),
					nothingTimed(view),
				)
			: nothingToPlot(plansChecked),
		"tasks-per-week": unless(plot.planTasks.length > 0, NO_KNOWN_CAP),
		"ranked-cost": unless(
			plot.costRows.length > 0,
			nothingToRank(plansChecked),
		),
	};
}

/**
 * Everything the page's charts draw for a view: the checked plans' plan
 * lines for the shown families, their API lines when pay per token is on,
 * the rows the range charts rank, and why any chart is empty.
 */
export function pagePlot(view: ChartView): PagePlot {
	const checkedPlans = selectedPlans(view);
	const checked = new Set(checkedPlans);
	const shownFamilies = selectedFamilies(view);
	const hiddenEfforts = hiddenReasoning(view);
	const lines = valueLines({
		benchmarks: leaderboards[view.benchmark].models,
		families: shownFamilies,
		plans: plans.filter((p) => checked.has(p.id)),
		samples,
		showApi: view.api,
		hiddenEfforts,
	});
	const series = buildSeries(lines);
	const plot = {
		checkedPlans,
		shownFamilies,
		hiddenEfforts,
		series,
		pricings: pricingStyles(series),
		planTasks: tasksPerWeek(lines),
		costRows: rankedCost(lines),
	};
	return { ...plot, empty: emptyCharts(view, plot) };
}
