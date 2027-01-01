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

const MISSING = "—";

/** How the hovered figure moved from the selected one, for the hovered model. */
export type Change = { text: string; tone: "better" | "worse" | "same" };

const SAME: Change = { text: "Same", tone: "same" };
const UNKNOWN: Change = { text: MISSING, tone: "same" };

/** One row of a comparison: both figures as printed, and the change chip. */
type ComparedFigures = { selected: string; hovered: string; change: Change };

export type Row = {
	label: string;
	value: (point: ValuePoint) => number | null;
	/** One figure on its own, for a single point's card. */
	format: (value: number) => string;
	/** A comparison's figures and chip, which can only be made together. */
	compare: (selected: number | null, hovered: number | null) => ComparedFigures;
};

/**
 * Prints a figure to more places than usual, to tell two close ones apart.
 * Only for costs under $1 and times under a minute, where the usual formats
 * can be too coarse.
 */
type Finer = {
	print: (value: number, decimals: number) => string;
	startDecimals: (smaller: number) => number;
};

/** Three significant digits of the smaller cost, then as many as needed. */
const FINER_COST: Finer = {
	print: (usd, decimals) => `$${usd.toFixed(decimals)}`,
	startDecimals: (smaller) => Math.max(0, 2 - Math.floor(Math.log10(smaller))),
};

/** Tenths of a second, then as many places as needed. */
const FINER_TIME: Finer = {
	print: (seconds, decimals) => `${seconds.toFixed(decimals)}s`,
	startDecimals: () => 1,
};

/** Both figures to the fewest equal places, from the start, that differ. */
function toldApart(finer: Finer, selected: number, hovered: number) {
	let decimals = finer.startDecimals(Math.min(selected, hovered));
	for (;;) {
		const figures = {
			selected: finer.print(selected, decimals),
			hovered: finer.print(hovered, decimals),
		};
		if (figures.selected !== figures.hovered) return figures;
		decimals += 1;
	}
}

function shown(format: Row["format"], value: number | null) {
	return value === null ? MISSING : format(value);
}

/**
 * `usual`, unless its chip names a direction beside two figures that print
 * alike. Then `finer` gives them more places; without it the chip says "Same".
 */
function agreeing(
	usual: ComparedFigures,
	selected: number,
	hovered: number,
	finer: Finer | undefined,
): ComparedFigures {
	const { change } = usual;
	if (change.tone === "same" || usual.selected !== usual.hovered) return usual;
	if (!finer) return { ...usual, change: SAME };
	return { ...toldApart(finer, selected, hovered), change };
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
		const claimed = { ...usual, change: change(selected, hovered) };
		return agreeing(claimed, selected, hovered, finer);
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
	// Larger over smaller, so a swapped pair rounds alike. Twelve digits keep
	// an exact 1.05 from landing just under it.
	const ratio = Math.max(selected, hovered) / Math.min(selected, hovered);
	const { factor, same } = ratioFactor(Number(ratio.toPrecision(12)));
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
				(selected, hovered) => multipleChange(COST_WORDS, selected, hovered),
				FINER_COST,
			),
		},
		{
			label: view.tokensLabel.replace(PER_TASK, ""),
			value: (p) => p.benchmark.tokensPerTask,
			format: formatTokens,
			compare: comparing(formatTokens, (selected, hovered) =>
				multipleChange(TOKEN_WORDS, selected, hovered),
			),
		},
		{
			label: "Time",
			value: (p) => p.benchmark.secondsPerTask,
			format: formatDuration,
			compare: comparing(
				formatDuration,
				(selected, hovered) => multipleChange(TIME_WORDS, selected, hovered),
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
