// Import-free, so scripts run by plain `node` can load it.

/** The generated files a refresh rewrites, by snapshot field. */
export const GENERATED_FILES = {
	benchmarks: "benchmarks.json",
	aaEvals: "aa-evals.json",
	frontierCode: "frontiercode.json",
	chart: "chart-benchmarks.json",
	plans: "plans.json",
} as const;
export type GeneratedField = keyof typeof GENERATED_FILES;
export type GeneratedFile = (typeof GENERATED_FILES)[GeneratedField];
