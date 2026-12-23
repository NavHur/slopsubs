import {
	isReadonlyArrayNonEmpty,
	type NonEmptyReadonlyArray,
} from "effect/Array";
import { leaderboards, samples } from "#/data";
import type { FamilyId, PlanId } from "#/domain/model";
import {
	type CostRow,
	type PlanTasks,
	rankedCost,
	tasksPerWeek,
} from "#/domain/ranges";
import type { TimedPoint } from "#/domain/tradeoffs";
import { usagePromotionsOn, type ValueLine, valueLines } from "#/domain/value";
import { BENCHMARK_VIEWS } from "./benchmarks";
import { plansPriced } from "./promos";
import {
	buildSeries,
	type PricingId,
	type PricingStyle,
	pricingStyles,
	type Series,
	timedSeries,
} from "./series";
import {
	type PinnableChart,
	type ChartView,
	hiddenReasoning,
	type ReasoningLevel,
	selectedFamilies,
	selectedPlans,
} from "./view";

/** A chart that draws its items, never none, or draws nothing and says why. */
export type ChartPlot<Item> =
	| {
			kind: "draws";
			drawn: NonEmptyReadonlyArray<Item>;
			/** Whether a plotted family counts a usage promotion. */
			promoted: boolean;
	  }
	| { kind: "empty"; reason: string };

/** What each plotted chart draws one of. */
export type DrawnItem = {
	"cost-vs-score": Series;
	/** A line cut to its timed points. */
	tradeoffs: Series<TimedPoint>;
	"tasks-per-week": PlanTasks;
	"ranked-cost": CostRow;
};

/** Each plotted chart's plot. */
export type ChartPlots = { [C in PinnableChart]: ChartPlot<DrawnItem[C]> };

/** What the page's charts draw for one view; see the glossary's Page plot. */
export type PagePlot = {
	checkedPlans: readonly PlanId[];
	shownFamilies: readonly FamilyId[];
	hiddenEfforts: readonly ReasoningLevel[];
	/** How each pricing on the page draws, for the side panel and the keys. */
	pricings: ReadonlyMap<PricingId, PricingStyle>;
	/** Each chart's entry: what it draws (the plan lines and their API
	 * lines, styled as every chart draws them, or the rows it ranks), or
	 * why it draws nothing. */
	charts: ChartPlots;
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

/** A chart that draws `items`, or, with none, says `reason` instead. */
function chartPlot<Item>(
	items: readonly Item[],
	reason: string,
	promoted: boolean,
): ChartPlot<Item> {
	return isReadonlyArrayNonEmpty(items)
		? { kind: "draws", drawn: items, promoted }
		: { kind: "empty", reason };
}

function countsPromotion({ modelId, points }: Series) {
	const { pricing } = points[0];
	return (
		pricing.kind === "plan" &&
		usagePromotionsOn(pricing.plan, [modelId]).length > 0
	);
}

function chartPlots({
	view,
	plansChecked,
	lines,
	series,
}: {
	view: ChartView;
	plansChecked: boolean;
	lines: readonly ValueLine[];
	series: readonly Series[];
}): ChartPlots {
	const nothing = nothingToPlot(plansChecked);
	const timed = timedSeries(series);
	const promoted = series.some(countsPromotion);
	return {
		"cost-vs-score": chartPlot(series, nothing, promoted),
		tradeoffs: chartPlot(
			timed,
			series.length > 0 ? nothingTimed(view) : nothing,
			timed.some(countsPromotion),
		),
		"tasks-per-week": chartPlot(tasksPerWeek(lines), NO_KNOWN_CAP, promoted),
		"ranked-cost": chartPlot(
			rankedCost(lines),
			nothingToRank(plansChecked),
			promoted,
		),
	};
}

/**
 * Everything the page's charts draw for a view: the checked plans' plan
 * lines for the shown families, their API lines when pay per token is on,
 * the rows the range charts rank, and why any chart is empty.
 */
export function pagePlot(
	view: ChartView,
	plans = plansPriced(view.promos),
): PagePlot {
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
	return {
		checkedPlans,
		shownFamilies,
		hiddenEfforts,
		pricings: pricingStyles(series),
		charts: chartPlots({
			view,
			plansChecked: checkedPlans.length > 0,
			lines,
			series,
		}),
	};
}
