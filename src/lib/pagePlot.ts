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
import { type ModelColor, modelColors } from "./families";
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

/** The plans and models that the page compares. */
export type Compared = {
	plans: readonly PlanId[];
	families: readonly FamilyId[];
};

/** What the page's charts draw for one view; see the glossary's Page plot. */
export type PagePlot = {
	hiddenEfforts: readonly ReasoningLevel[];
	/** Each shown model's color, one across the charts and lists. */
	colorOf: ModelColor;
	/** How each pricing on the page draws, for the keys. */
	pricings: ReadonlyMap<PricingId, PricingStyle>;
	/** Each chart's entry: what it draws (the plan lines and their API
	 * lines, styled as every chart draws them, or the rows it ranks), or
	 * why it draws nothing. */
	charts: ChartPlots;
};

/** The plans, by their pricing, and the models that a chart has lines for. */
export type Drawn = {
	pricings: ReadonlySet<PricingId>;
	families: ReadonlySet<FamilyId>;
};

/** What an open chart draws. The range charts rank the first chart's lines, and
 * a chart that finds no time to weigh says so itself. */
export function drawnIn({ charts }: PagePlot, open: PinnableChart): Drawn {
	const { tradeoffs, "cost-vs-score": all } = charts;
	const timed = open === "tradeoffs" && tradeoffs.kind === "draws";
	const plot = timed ? tradeoffs : all;
	const lines: readonly Series[] = plot.kind === "draws" ? plot.drawn : [];
	return {
		pricings: new Set(lines.map(({ pricing }) => pricing.id)),
		families: new Set(lines.map(({ modelId }) => modelId)),
	};
}

/** Whether any plan is picked, and any model. */
type Picked = { plans: boolean; models: boolean };

/** What every chart says when no plan draws a line. There is no API line then
 * either, so the fix is a plan or a model, not the API toggle. With both
 * picked, the lines under the chart say why each model is missing. */
function nothing(picked: Picked, toDo: string, withPlan: string): string {
	if (!picked.plans) return `Nothing to ${toDo}. Pick a plan to ${withPlan}.`;
	return picked.models
		? `Nothing to ${toDo}. The reason for each picked model is below.`
		: `Nothing to ${toDo}. Pick a model that the picked plans include.`;
}

function nothingTimed(view: ChartView): string {
	const { tabLabel } = BENCHMARK_VIEWS[view.benchmark];
	return `No plotted model has a time per task on ${tabLabel}. Pick another benchmark to weigh time too.`;
}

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
	picked,
	lines,
	series,
}: {
	view: ChartView;
	picked: Picked;
	lines: readonly ValueLine[];
	series: readonly Series[];
}): ChartPlots {
	const undrawn = nothing(picked, "draw", "compare it with API prices");
	const timed = timedSeries(series);
	const promoted = series.some(countsPromotion);
	return {
		"cost-vs-score": chartPlot(series, undrawn, promoted),
		tradeoffs: chartPlot(
			timed,
			series.length > 0 ? nothingTimed(view) : undrawn,
			timed.some(countsPromotion),
		),
		"tasks-per-week": chartPlot(
			tasksPerWeek(lines),
			nothing(picked, "draw", "count its tasks"),
			promoted,
		),
		"ranked-cost": chartPlot(
			rankedCost(lines),
			nothing(picked, "rank", "rank its costs"),
			promoted,
		),
	};
}

/**
 * Everything the page's charts draw for a view: the compared plans' plan
 * lines for the compared models, their API lines when pay per token is on,
 * the rows the range charts rank, and why any chart is empty.
 */
export function pagePlot(
	view: ChartView,
	compared: Compared,
	plans = plansPriced(view.promos),
): PagePlot {
	const { families } = compared;
	const picked = new Set(compared.plans);
	const hiddenEfforts = hiddenReasoning(view);
	const lines = valueLines({
		benchmarks: leaderboards[view.benchmark].models,
		families,
		plans: plans.filter((p) => picked.has(p.id)),
		samples,
		showApi: view.api,
		hiddenEfforts,
	});
	const colorOf = modelColors(families);
	const series = buildSeries(lines, colorOf);
	return {
		hiddenEfforts,
		colorOf,
		pricings: pricingStyles(series),
		charts: chartPlots({
			view,
			picked: {
				plans: picked.size > 0,
				models: families.length > 0,
			},
			lines,
			series,
		}),
	};
}
