import { useMemo } from "react";
import type { ValuePoint } from "#/domain/value";
import { paretoFrontier } from "#/lib/chart";
import type { RestingEmphasis } from "./chartFocus";
import type { CostScore } from "./geometry";
import { type OnScale, runsWithin } from "./onScale";

/**
 * The plotted points on the Pareto frontier (`lit`, which includes points
 * tied with a vertex) and their models, which stay lit while nothing is
 * singled out; both empty in NO_FRONTIER. No point past the cost axis's edge
 * beats a plotted one, so the plotted points' frontier is the whole
 * frontier's plotted part.
 */
type Frontier = RestingEmphasis;

const NO_FRONTIER: Frontier = {
	lit: new Set<ValuePoint>(),
	models: [],
};

function tieKey(p: ValuePoint) {
	return `${p.costPerTaskUsd}|${p.score}`;
}

function frontierOf(points: readonly ValuePoint[]): Frontier {
	const vertices = paretoFrontier(points);
	const vertexKeys = new Set(vertices.map(tieKey));
	const lit = points.filter((p) => vertexKeys.has(tieKey(p)));
	return {
		lit: new Set(lit),
		models: [...new Set(lit.map((p) => p.benchmark.family))],
	};
}

export function useFrontier(
	points: readonly ValuePoint[],
	showPareto: boolean,
) {
	return useMemo(
		() => (showPareto ? frontierOf(points) : NO_FRONTIER),
		[points, showPareto],
	);
}

/**
 * The frontier over every point, plotted or not, up to the cost axis's edge:
 * where it runs on past the edge, it ends there.
 */
export function useFrontierLine(view: OnScale, showPareto: boolean) {
	return useMemo(
		(): readonly CostScore[] =>
			showPareto
				? (runsWithin(paretoFrontier(view.points), view.cost.domain[1])[0] ??
					[])
				: [],
		[view, showPareto],
	);
}
