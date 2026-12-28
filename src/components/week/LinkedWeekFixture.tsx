import { useState } from "react";
import type { BenchmarkId } from "#/domain/enums";
import type { Plan } from "#/domain/model";
import { planValue } from "#/domain/value";
import type { FitSearch } from "#/lib/fit";
import type { ChartPick, ChartSelection } from "#/lib/weekCharts";
import type { WeekPatch } from "./useWeekFit";
import { WeekSection } from "./WeekSection";

/** Charts with nothing picked, for the tests that leave them alone. */
const NO_CHARTS: ChartSelection = {
	plans: [],
	families: [],
	api: true,
	hiddenReasoning: [],
};

function ignore() {
	// The test doesn't watch this.
}

type Linked = { fit: FitSearch | undefined; benchmark: BenchmarkId };

/** The week over `plans` as the page mounts it: what it writes comes back to it
 * as the link's own week. */
export function LinkedWeek({
	plans,
	fit,
	onWrite = ignore,
	shown = NO_CHARTS,
	onShow = ignore,
}: {
	plans: readonly Plan[];
	fit?: FitSearch;
	onWrite?: (patch: WeekPatch) => void;
	shown?: ChartSelection;
	onShow?: (pick: ChartPick) => void;
}) {
	const [linked, setLinked] = useState<Linked>({
		fit,
		benchmark: "intelligence",
	});
	const [values] = useState(() => plans.map((plan) => planValue(plan, [])));
	return (
		<WeekSection
			{...linked}
			promos
			onPromosChange={ignore}
			plans={values}
			onChange={(patch) => {
				onWrite(patch);
				setLinked({ ...linked, ...patch });
			}}
			charts={{ shown, onShow }}
		/>
	);
}
