import type { BenchmarkPoint } from "./model";

/** Whether a task has a price. A benchmark can give one of $0 for a model that
 * nobody sells by the token, which is no price at all. */
export function hasCost(
	point: BenchmarkPoint,
): point is BenchmarkPoint & { costPerTaskUsd: number } {
	return point.costPerTaskUsd !== null && point.costPerTaskUsd > 0;
}
