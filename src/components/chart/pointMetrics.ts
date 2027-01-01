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

/** One row of a comparison: both figures as printed, and the change chip. */
export type Comparison = { selected: string; hovered: string; change: Change };

export type Row = {
	label: string;
	value: (point: ValuePoint) => number | null;
	/** One figure on its own, for a single point's card. */
	format: (value: number) => string;
	/** A comparison's figures and chip, which can only be made together. */
	compare: (selected: number | null, hovered: number | null) => Comparison;
};

/** Prints a figure to more places than usual, to tell two close ones apart. */
type Finer = {
	print: (value: number, decimals: number) => string;
	startDecimals: (smaller: number) => number;
};

/** Three significant digits of the smaller cost, then as many as needed. */
const FINER_COST: Finer = {
	print: (usd, decimals) => `$${usd.toFixed(decimals)}`,
	startDecimals: (smaller) => 2 - Math.floor(Math.log10(smaller)),
};

/** Tenths of a second, then as many places as needed. */
const FINER_TIME: Finer = {
	print: (seconds, decimals) => `${seconds.toFixed(decimals)}s`,
	startDecimals: () => 1,
};

/** Both figures to the fewest equal places, from the start, that differ. */
function toldApart(finer: Finer, selected: number, hovered: number) {
	let decimals = finer.startDecimals(Math.min(selected, hovered));
	while (finer.print(selected, decimals) === finer.print(hovered, decimals)) {
		decimals += 1;
	}
	return {
		selected: finer.print(selected, decimals),
		hovered: finer.print(hovered, decimals),
	};
}

type Figures = Pick<Comparison, "selected" | "hovered">;

function shown(format: Row["format"], value: number | null) {
	return value === null ? MISSING : format(value);
}

/**
 * `claim` beside figures that bear it out. Where a direction sits beside two
 * that print alike, `apart` gives them more places; a row without it says
 * "Same" instead.
 */
function backed(
	usual: Figures,
	claim: Change,
	apart: (() => Figures) | undefined,
): Comparison {
	if (claim.tone === "same" || usual.selected !== usual.hovered) {
		return { ...usual, change: claim };
	}
	if (!apart) return { ...usual, change: SAME };
	return { ...apart(), change: claim };
}

/** A row's `compare`. `finer` prints the figures `format` can't tell apart. */
function comparing(
	format: Row["format"],
	change: (selected: number, hovered: number) => Change,
	finer?: Finer,
): Row["compare"] {
	return function compare(selected, hovered) {
		const usual = {
			selected: shown(format, selected),
			hovered: shown(format, hovered),
		};
		if (selected === null || hovered === null) {
			return { ...usual, change: UNKNOWN };
		}
		const apart = finer && (() => toldApart(finer, selected, hovered));
		return backed(usual, change(selected, hovered), apart);
	};
}

/**
 * A score's change in points, where higher is better: "+3.8 pts". Taken from
 * the scores as shown, so the chip agrees with the two figures beside it.
 */
function scoreChange(selected: number, hovered: number): Change {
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
	selected: number,
	hovered: number,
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
			compare: comparing(view.formatScore, scoreChange),
		},
		{
			label: costLabel(points),
			value: (p) => p.costPerTaskUsd,
			format: formatUsd,
			compare: comparing(
				formatUsd,
				(s, h) => multipleChange(COST_WORDS, s, h),
				FINER_COST,
			),
		},
		{
			label: view.tokensLabel.replace(PER_TASK, ""),
			value: (p) => p.benchmark.tokensPerTask,
			format: formatTokens,
			compare: comparing(formatTokens, (s, h) =>
				multipleChange(TOKEN_WORDS, s, h),
			),
		},
		{
			label: "Time",
			value: (p) => p.benchmark.secondsPerTask,
			format: formatDuration,
			compare: comparing(
				formatDuration,
				(s, h) => multipleChange(TIME_WORDS, s, h),
				FINER_TIME,
			),
		},
	];
}

/** The tint's opacity is read by the contrast test in styles.test.ts. */
export const CHIP_BACKGROUND = {
	better: "bg-better/12",
	worse: "bg-worse/12",
	same: "",
} as const;
