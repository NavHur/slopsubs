// A whole benchmark point for tests that care about only some of its fields.

import type { BenchmarkPoint } from "./model";
import { familyId } from "./test-ids";

export function benchmarkPoint(
	fields: Partial<BenchmarkPoint> = {},
): BenchmarkPoint {
	return {
		id: "model",
		family: familyId("model"),
		name: "Model",
		lab: "lab",
		labName: "Lab",
		deprecated: false,
		effort: "max",
		effortLabel: "max",
		effortOrder: 60,
		score: 50,
		costPerTaskUsd: 1,
		tokensPerTask: null,
		secondsPerTask: null,
		inputPricePerMTokUsd: null,
		outputPricePerMTokUsd: null,
		...fields,
	};
}
