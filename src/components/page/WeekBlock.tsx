import { getRouteApi } from "@tanstack/react-router";
import { useRenderedView } from "#/lib/sharedLink";
import { DEFAULT_VIEW, hiddenReasoning } from "#/lib/view";
import { useViewUpdate } from "#/lib/viewRoute";
import { type ChartPick, pickPatch } from "#/lib/weekCharts";
import { WeekSection } from "../week/WeekSection";
import { goToChart } from "./scrollToCharts";
import type { ValuePageState } from "./useValuePage";

const Route = getRouteApi("/");

/** The chart the week's cheapest plans are shown in. */
const PROOF_CHART = "cost-vs-score";

/** The week, bound to the URL's `fit`. Comparing its plans in the charts
 * writes them to the charts' params, then goes there. */
export function WeekBlock({ page }: { page: ValuePageState }) {
	const { view, update, plot } = page;
	const navigate = useViewUpdate();
	const fit = useRenderedView(
		Route.useSearch({
			select: (search) => search.fit,
			structuralSharing: true,
		}),
		DEFAULT_VIEW.fit,
	);
	const shown = {
		plans: plot.checkedPlans,
		families: plot.shownFamilies,
		api: view.api,
		hiddenReasoning: hiddenReasoning(view),
	};
	function show(pick: ChartPick) {
		navigate({ ...pickPatch(pick, shown), chart: PROOF_CHART })
			.then(() => goToChart(PROOF_CHART))
			.catch((cause: unknown) => reportError(cause));
	}
	return (
		<WeekSection
			ref={page.week}
			benchmark={view.benchmark}
			promos={view.promos}
			onPromosChange={(promos) => update({ promos })}
			fit={fit}
			onChange={update}
			charts={{ shown, onShow: show }}
		/>
	);
}
