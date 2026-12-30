import { type Ref, useMemo, useState } from "react";
import type { Plan, PlanId } from "#/domain/model";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { type FitSearch, planValues } from "#/lib/fit";
import { lineupColumns } from "#/lib/lineup";
import { headline } from "#/lib/lineupCopy";
import { AUTO } from "#/lib/linkedPicks";
import { drawnFamilies, pickedPlans } from "#/lib/picks";
import { replaced, toggled } from "#/lib/selections";
import type { ViewSearch } from "#/lib/view";
import { useLists } from "../choose/useLists";
import { useWeek, type WeekHandle } from "../week/useWeek";
import { useWeekResult } from "../week/useWeekResult";

/** The parts of a view that say what is compared. */
export type ComparedView = Pick<
	ViewSearch,
	"benchmark" | "promos" | "api" | "plans" | "families" | "fit"
>;

export type ComparisonProps = {
	ref?: Ref<WeekHandle>;
	view: ComparedView;
	/** Every plan's value; the data's, unless a test brings its own. */
	values?: ReturnType<typeof planValues>;
	onChange: (patch: Partial<ComparedView>) => void;
};

/** The same list as before while it holds the same IDs, so that what is worked
 * out from it stays as it is. */
export function useSameIds<Id extends string>(
	ids: readonly Id[],
): readonly Id[] {
	const [kept, setKept] = useState(ids);
	const isSame =
		kept.length === ids.length && kept.every((id, i) => id === ids[i]);
	if (!isSame) setKept(ids);
	return isSame ? kept : ids;
}

/** The ways to change which plans are compared. They stay the same while the
 * picks do, so that a button for a plan has nothing to draw while the week's
 * amount is dragged. */
function usePlanChoice(
	picked: readonly Plan[],
	{ view, onChange }: Pick<ComparisonProps, "view" | "onChange">,
) {
	const ids = useSameIds(picked.map(({ id }) => id));
	const { api } = view;
	const isAutomatic = view.plans === AUTO;
	return useMemo(
		() => ({
			/** The compared plans, by ID. */
			ids,
			/** Whether the page picks them for the week. */
			isAutomatic,
			toggle: (id: PlanId) => onChange({ plans: toggled(ids, id) }),
			/** Puts a plan in the place of a compared one. */
			swap: (from: PlanId, to: PlanId) =>
				onChange({ plans: replaced(ids, from, to) }),
			/** Leaves the picking to the page, or keeps what it picked last. */
			toggleAutomatic: () => onChange({ plans: isAutomatic ? [...ids] : AUTO }),
			/** Compares these plans and no others. */
			pick: (plans: readonly PlanId[]) => onChange({ plans: [...plans] }),
			toggleApi: () => onChange({ api: !api }),
		}),
		[ids, isAutomatic, api, onChange],
	);
}

/**
 * What both pages turn on: the visitor's week, how every plan does on it, and
 * which plans and models they compare.
 */
export function useComparison({
	ref,
	view,
	values = planValues(view.promos),
	onChange,
}: ComparisonProps) {
	const { benchmark, promos, api } = view;
	const week = useWeek({ ref, benchmark, fit: view.fit, onChange });
	const { inputs } = week;
	const result = useWeekResult({ benchmark, plans: values, inputs });
	const plans = values.map(({ plan }) => plan);
	const picked = pickedPlans(view.plans, { plans, result, have: inputs.have });
	const choice = usePlanChoice(picked, { view, onChange });
	const columns = lineupColumns(picked, result);
	const benchmarkName = BENCHMARK_VIEWS[benchmark].tabLabel;
	return {
		benchmark,
		benchmarkName,
		week,
		result,
		values,
		/** The compared plans, and whether paying per token stands beside them. */
		picked,
		api,
		choice,
		/** The lists of plans and models, one of which can be open. */
		lists: useLists(choice.ids),
		/** How the compared plans do on the week, cheapest first, and what the page
		 * says about them. */
		columns,
		said: headline(result, { columns, inputs, showsApi: api, benchmarkName }),
		/** Changes the week's models, which the charts then draw too. */
		pickModels: (patch: Partial<FitSearch>) => {
			week.change(patch);
			if (view.families !== AUTO) onChange({ families: AUTO });
		},
		/** The models picked for the charts, and whether a link names them apart
		 * from the week's. */
		chartFamilies: drawnFamilies(view.families, inputs),
		drawsOthers: view.families !== AUTO,
		promos,
		countPromos: (counted: boolean) => onChange({ promos: counted }),
	};
}

export type Comparison = ReturnType<typeof useComparison>;
