import type { NonEmptyReadonlyArray } from "effect/Array";
import { useMemo } from "react";
import { linePoints } from "#/domain/value";
import { groupByModel, type Series } from "#/lib/series";
import { isMeasured, useElementSize } from "#/lib/useElementSize";
import { modelNamingFor } from "./geometry";

/** Labels allow wide charts to use tags. The value chart follows the toggle,
 * and the trade-off chart always allows them. */
export function usePlotFrame(
	series: NonEmptyReadonlyArray<Series>,
	{
		labels,
		tagHeight,
	}: { labels: boolean; tagHeight: (width: number) => number },
) {
	const [ref, size] = useElementSize();
	const points = useMemo(() => linePoints(series), [series]);
	const models = useMemo(() => groupByModel(series), [series]);
	const modelNaming = modelNamingFor(
		size.width,
		labels,
		models.map((model) => model.name),
		tagHeight(size.width),
	);
	return {
		ref,
		size,
		measured: isMeasured(size),
		modelNaming,
		models,
		points,
		series,
	};
}

export type PlotFrame = ReturnType<typeof usePlotFrame>;
