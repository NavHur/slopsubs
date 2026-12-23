// Each eval's score field. The weight recovers cost per task from AA's weighted
// cost; the task count turns an eval page's token total into tokens per task.

import type { AaRecord } from "./aa-model-pages";
import type { AaEvalId } from "./eval-units";

/** The score fields of a model record, one or more per eval; the record's own
 * schema types them, so a renamed field fails to compile here. */
type ScoreFields = Pick<
	AaRecord,
	| "briefcaseBreakdown"
	| "automationbenchPartialScore"
	| "terminalBench41"
	| "frontiercode20"
	| "omniscience"
	| "gdpPdfAllPass"
	| "hleDiamond"
	| "frontierphysics"
	| "terminalBenchScience"
>;

type Score = number | null | undefined;

type EvalIndexEntry = {
	/** Reads the eval's score out of a model record. */
	score: (record: ScoreFields) => Score;
	/** The eval's page on AA: `/evaluations/<page>`. */
	page: string;
	/** The share of the index the eval carries; the weights sum to 1. */
	weight: number;
	/** The number of tasks the eval's token counts add up over. */
	tasks: number;
};

export const AA_EVAL_INDEX = {
	"aa-briefcase": {
		score: (r) => r.briefcaseBreakdown?.overall.elo,
		page: "aa-briefcase",
		weight: 0.15,
		tasks: 91,
	},
	"automationbench-aa": {
		score: (r) => r.automationbenchPartialScore,
		page: "automationbench-aa",
		weight: 0.05,
		tasks: 100,
	},
	"terminalbench-4-1": {
		score: (r) => r.terminalBench41,
		page: "terminalbench-4-1",
		weight: 0.1,
		tasks: 66,
	},
	"frontiercode-2-0": {
		score: (r) => r.frontiercode20,
		page: "frontiercode-2-0",
		weight: 0.15,
		tasks: 132,
	},
	omniscience: {
		score: (r) => r.omniscience,
		page: "omniscience",
		weight: 0.15,
		tasks: 3000,
	},
	"gdp-pdf": {
		score: (r) => r.gdpPdfAllPass,
		page: "gdp-pdf",
		weight: 0.05,
		tasks: 100,
	},
	"hle-diamond": {
		score: (r) => r.hleDiamond,
		page: "hle-diamond",
		weight: 0.1,
		tasks: 1000,
	},
	frontierphysics: {
		score: (r) => r.frontierphysics,
		page: "frontierphysics",
		weight: 0.1,
		tasks: 54,
	},
	"terminal-bench-science": {
		score: (r) => r.terminalBenchScience,
		page: "terminal-bench-science",
		weight: 0.15,
		tasks: 70,
	},
} satisfies Record<AaEvalId, EvalIndexEntry>;

/** Whether AA's eval slug is one the importer has a weight for. */
export function isAaEvalId(slug: string): slug is AaEvalId {
	return Object.hasOwn(AA_EVAL_INDEX, slug);
}
