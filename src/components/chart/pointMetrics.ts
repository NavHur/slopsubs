import {
	printedScore,
	printedScoreGap,
	SCORE_DECIMALS,
} from "#/domain/rounding";
import type { ValuePoint } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import {
	formatDuration,
	formatTokens,
	formatUsd,
	ratioFactor,
} from "#/lib/format";

export const MISSING = "—";

/** How the hovered figure moved from the selected one, for the hovered model. */
export type Change = { text: string; tone: "better" | "worse" | "same" };

const SAME: Change = { text: "Same", tone: "same" };
const UNKNOWN: Change = { text: MISSING, tone: "same" };

export type Row = {
	label: string;
	value: (point: ValuePoint) => number | null;
	format: (value: number) => string;
	change: (hovered: number, selected: number) => Change;
};

/**
 * A score's change in points, where higher is better: "+3.8 pts". Taken from
 * the scores as shown, so the chip agrees with the two figures beside it.
 */
function scoreChange(hovered: number, selected: number): Change {
	const points = printedScoreGap(printedScore(selected), printedScore(hovered));
	if (points === 0) return SAME;
	const size = Math.abs(points).toFixed(SCORE_DECIMALS);
	return points > 0
		? { text: `+${size} pts`, tone: "better" }
		: { text: `−${size} pts`, tone: "worse" };
}

/**
 * A change by a multiple, where less is better, in the words of the figure:
 * "151× cheaper", "2.4× slower". Matches the plan note's "21× cheaper than API".
 */
function multipleChange(
	words: { fewer: string; more: string },
	hovered: number,
	selected: number,
): Change {
	if (hovered <= 0 || selected <= 0) return UNKNOWN;
	const { factor, same } = ratioFactor(hovered / selected);
	if (same) return SAME;
	return hovered < selected
		? { text: `${factor} ${words.fewer}`, tone: "better" }
		: { text: `${factor} ${words.more}`, tone: "worse" };
}

const COST_WORDS = { fewer: "cheaper", more: "pricier" };
const TOKEN_WORDS = { fewer: "fewer", more: "more" };
const TIME_WORDS = { fewer: "faster", more: "slower" };

/** The table's head says "Per task", so the labels need not. */
const PER_TASK = / per task$/;

/** Plan points cost a share of the subscription, not the API bill. */
function costLabel(points: readonly ValuePoint[]) {
	return points.some((p) => p.pricing.kind === "plan")
		? "Effective cost"
		: "Cost";
}

/**
 * Per-task metric rows shared by single-point details and two-point
 * comparisons. The table head says "Per task", so row labels omit it.
 */
export function pointMetricRows(
	points: readonly ValuePoint[],
	view: BenchmarkView,
): Row[] {
	return [
		{
			label: "Score",
			value: (p) => p.score,
			format: view.formatScore,
			change: scoreChange,
		},
		{
			label: costLabel(points),
			value: (p) => p.costPerTaskUsd,
			format: formatUsd,
			change: (h, s) => multipleChange(COST_WORDS, h, s),
		},
		{
			label: view.tokensLabel.replace(PER_TASK, ""),
			value: (p) => p.benchmark.tokensPerTask,
			format: formatTokens,
			change: (h, s) => multipleChange(TOKEN_WORDS, h, s),
		},
		{
			label: "Time",
			value: (p) => p.benchmark.secondsPerTask,
			format: formatDuration,
			change: (h, s) => multipleChange(TIME_WORDS, h, s),
		},
	];
}

export function changeOf(
	row: Row,
	hovered: number | null,
	selected: number | null,
) {
	if (hovered === null || selected === null) return UNKNOWN;
	return row.change(hovered, selected);
}

/** The tint's opacity is read by the contrast test in styles.test.ts. */
export const CHIP_BACKGROUND = {
	better: "bg-better/12",
	worse: "bg-worse/12",
	same: "",
} as const;
