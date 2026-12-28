import { type RefObject, useMemo } from "react";
import type { BenchmarkId } from "#/domain/enums";
import { chartCoverage } from "#/lib/coverage";
import { AUTO } from "#/lib/linkedPicks";
import { drawnIn, pagePlot } from "#/lib/pagePlot";
import { plansPriced } from "#/lib/promos";
import type { ChartView, PinnableChart, ViewSearch } from "#/lib/view";
import type { WeekHandle } from "../week/useWeek";
import { type Comparison, useSameIds } from "./useComparison";

type ChartsView = {
	view: ChartView;
	/** The open one. */
	chart: PinnableChart;
	camera: string | undefined;
	update: (patch: Partial<ViewSearch>) => void;
	week: RefObject<WeekHandle | null>;
};

/**
 * What the charts draw for the compared plans and models. It stays the same
 * object until one of those changes, or how the charts are drawn, so that they
 * hold still while the week's amount is dragged.
 */
export function useCharts(
	{ choice, chartFamilies, drawsOthers }: Comparison,
	{ view, chart, camera, update, week }: ChartsView,
) {
	const planIds = choice.ids;
	const families = useSameIds(chartFamilies);
	const compared = useMemo(() => {
		const picked = new Set(planIds);
		const plans = plansPriced(view.promos).filter(({ id }) => picked.has(id));
		const plot = pagePlot(view, { plans: planIds, families });
		const coverage = chartCoverage(view.benchmark, plans, plot.hiddenEfforts);
		return { plans, families, plot, coverage };
	}, [view, planIds, families]);
	return useMemo(
		() => ({
			...compared,
			/** What the open chart has lines for. */
			drawn: drawnIn(compared.plot, chart),
			view,
			chart,
			camera,
			update,
			/** Whether a link names their models apart from the week's. */
			drawsOthers,
			drawWeekModels: () => update({ families: AUTO }),
			chooseBenchmark: (id: BenchmarkId) => week.current?.chooseBenchmark(id),
		}),
		[compared, view, chart, camera, update, drawsOthers, week],
	);
}

export type ChartsState = ReturnType<typeof useCharts>;
