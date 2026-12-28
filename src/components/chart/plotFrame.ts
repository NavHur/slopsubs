import type { NonEmptyReadonlyArray } from "effect/Array";
import { useMemo } from "react";
import { linePoints } from "#/domain/value";
import { groupByModel, type Series } from "#/lib/series";
import { isMeasured } from "#/lib/useElementSize";
import { modelNamingFor } from "./geometry";
import { useChartRef } from "./useChartRef";

/** Labels allow wide charts to use tags. The value chart follows the toggle,
 * and the trade-off chart always allows them. */
export function usePlotFrame(
	series: NonEmptyReadonlyArray<Series>,
	{
		labels,
		tagHeight,
	}: { labels: boolean; tagHeight: (width: number) => number },
) {
	const { ref, element, size } = useChartRef();
	const points = useMemo(() => linePoints(series), [series]);
	const models = useMemo(() => groupByModel(series), [series]);
	const modelNaming = modelNamingFor(
		size.width,
		labels,
		models.length,
		tagHeight(size.width),
	);
	return {
		ref,
		element,
		size,
		measured: isMeasured(size),
		modelNaming,
		models,
		points,
		series,
	};
}

export type PlotFrame = ReturnType<typeof usePlotFrame>;
