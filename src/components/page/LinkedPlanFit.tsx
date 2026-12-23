import { getRouteApi } from "@tanstack/react-router";
import type { BenchmarkId } from "#/domain/enums";
import {
	type ChartPick,
	type ChartSelection,
	pickPatch,
} from "#/lib/fitCharts";
import { useRenderedView } from "#/lib/sharedLink";
import { DEFAULT_VIEW } from "#/lib/view";
import { useViewUpdate } from "#/lib/viewRoute";
import { PlanFitSection } from "../fit/PlanFitSection";
import type { SectionJump } from "./ChartNav";

const Route = getRouteApi("/");

/** The "Which plan fits" inputs to render; see useRenderedView. */
function useRenderedFit() {
	return useRenderedView(
		Route.useSearch({
			select: (search) => search.fit,
			structuralSharing: true,
		}),
		DEFAULT_VIEW.fit,
	);
}

/**
 * The "Which plan fits" section, bound to the URL's `fit` param. Showing its
 * result in the charts writes their params, then jumps to the first chart.
 */
export function LinkedPlanFit({
	benchmark,
	promos,
	shown,
	jumpTo,
}: {
	benchmark: BenchmarkId;
	promos: boolean;
	shown: ChartSelection;
	jumpTo: SectionJump;
}) {
	const fit = useRenderedFit();
	const update = useViewUpdate();
	// After the write, so the jump's own `chart` write starts from it.
	function show(pick: ChartPick) {
		update(pickPatch(pick, shown))
			.then(() => jumpTo("cost-vs-score"))
			.catch((cause: unknown) => reportError(cause));
	}
	return (
		<PlanFitSection
			benchmark={benchmark}
			promos={promos}
			fit={fit}
			onChange={(next) => {
				update({ fit: next }).catch((cause: unknown) => reportError(cause));
			}}
			charts={{ shown, onShow: show }}
		/>
	);
}
