// Value sets shared by the schemas and the page. Kept here so the page does
// not import the dataset schemas.

export const EFFORTS = [
	"none",
	"minimal",
	"low",
	"medium",
	"default",
	"high",
	"xhigh",
	"max",
	/** GPT-6.3 Astra's long-running mode: up to 24 hours a turn. */
	"persistent",
] as const;

/**
 * Efforts a visitor can filter or cost a week at. "default" always shows and
 * "minimal" has no benchmark rows.
 */
export const REASONING_LEVELS = EFFORTS.filter(
	(effort) => effort !== "minimal" && effort !== "default",
);
export type ReasoningLevel = (typeof REASONING_LEVELS)[number];

/** The Intelligence Index evals the chart plots from the AA website. */
export const AA_EVAL_IDS = [
	"aa-briefcase",
	"automationbench-aa",
	"terminalbench-4-1",
	"frontiercode-2-0",
	"omniscience",
	"gdp-pdf",
	"hle-diamond",
	"frontierphysics",
	"terminal-bench-science",
] as const;

/** AA's index replaced Terminal-Bench 4.0 with 4.1 (same tasks, rescored). */
export const SUPERSEDED_AA_EVAL = {
	id: "terminalbench-4-0",
	successor: "terminalbench-4-1",
} as const satisfies { id: string; successor: (typeof AA_EVAL_IDS)[number] };

/** FrontierPhysics replaced CritPt with different tasks. */
export const RETIRED_AA_EVAL = {
	id: "critpt-v2-hard",
	successor: "frontierphysics",
} as const satisfies { id: string; successor: (typeof AA_EVAL_IDS)[number] };

/** The benchmarks the chart can plot, in tab order. */
export const BENCHMARK_IDS = [
	"intelligence",
	"frontiercode",
	...AA_EVAL_IDS,
] as const;
export type BenchmarkId = (typeof BENCHMARK_IDS)[number];

/** The `by` of a cap read off our own gauge rather than reported by others. */
export const OUR_GAUGE_READINGS = "slopsubs";
