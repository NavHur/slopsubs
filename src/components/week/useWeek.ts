import { type Ref, useImperativeHandle, useMemo, useRef } from "react";
import type { BenchmarkId } from "#/domain/enums";
import { fitInputs, type FitSearch } from "#/lib/fit";
import {
	measuredWeek,
	switchUnit,
	type UnitSwitch,
	type WeekUnit,
} from "#/lib/weekUnit";
import { useWeekFit, type WeekPatch } from "./useWeekFit";

/** How the charts change the page's benchmark. A week counted in tasks is
 * counted again in the new one's, and only the section knows the week. */
export type WeekHandle = { chooseBenchmark: (benchmark: BenchmarkId) => void };

/** The week on screen and the ways to change it, its unit among them. */
export function useWeek({
	ref,
	benchmark,
	fit: linked,
	onChange,
}: {
	ref?: Ref<WeekHandle>;
	benchmark: BenchmarkId;
	fit: FitSearch | undefined;
	onChange: (patch: WeekPatch) => void;
}) {
	const { fit, change, changeWith } = useWeekFit(linked, onChange);
	const inputs = useMemo(() => fitInputs(fit), [fit]);
	const week = measuredWeek(inputs, benchmark);
	const lastSwitch = useRef<UnitSwitch | null>(null);
	function measureIn(to: WeekUnit) {
		lastSwitch.current = switchUnit(week, to, lastSwitch.current);
		const { unit, amount } = lastSwitch.current.shown.inputs;
		changeWith(to === "apiUsd" ? benchmark : to, { unit, amount });
	}
	useImperativeHandle(ref, () => ({
		chooseBenchmark: (next) => {
			if (week.unit === "apiUsd") onChange({ benchmark: next });
			else measureIn(next);
		},
	}));
	return { ...week, change, measureIn };
}
