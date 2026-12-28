import { formatUsd } from "#/lib/format";
import type { AxisScale, ChartLayout, XScale } from "./geometry";
import type { Rect } from "./rects";

/** Narrowest clear space between neighbouring x-axis tick labels. */
export const MIN_TICK_LABEL_GAP_PX = 8;

/**
 * Mantissas of the log ticks within each decade, densest first: 1-2-5, then
 * the near-even 1-3, then decades alone.
 */
export const LOG_TICK_MANTISSAS = [[1, 2, 5], [1, 3], [1]] as const;
/** Linear tick counts tried, most first; d3 treats each as a hint. */
const LINEAR_TICK_COUNTS = [6, 5, 4, 3, 2, 1] as const;

/**
 * The densest ticks whose labels, at their estimated widths, keep at least
 * MIN_TICK_LABEL_GAP_PX apart: on a log axis 1-2-5 per decade, then 1-3,
 * then every decade, then every second or third decade and so on.
 */
export function xTicks(x: XScale, scale: AxisScale): number[] {
	const candidates = (
		scale === "linear" ? linearCandidates(x) : logCandidates(x.domain())
	).filter((ticks) => ticks.length > 0);
	const fitting = candidates.find((ticks) => labelsFit(ticks, x));
	// A lone label always fits. d3's own ticks cover a short log domain
	// that holds none of the mantissas, such as 0.0036–0.0048.
	return fitting ?? [middleOf(candidates.at(-1) ?? x.ticks())];
}

function middleOf(ticks: readonly number[]) {
	return ticks[Math.floor(ticks.length / 2)];
}

function linearCandidates(x: XScale): number[][] {
	return LINEAR_TICK_COUNTS.map((count) => x.ticks(count));
}

function logCandidates([lo, hi]: number[]): number[][] {
	const byMantissas = LOG_TICK_MANTISSAS.map((mantissas) =>
		logTickValues(lo, hi, mantissas),
	);
	const decades = logTickValues(lo, hi, [1]);
	const strides = Array.from({ length: decades.length - 1 }, (_, i) => i + 2);
	const everyNthDecade = strides.map((stride) =>
		decades.filter((_, i) => i % stride === 0),
	);
	return [...byMantissas, ...everyNthDecade];
}

/** Every mantissa × power of ten within [lo, hi]; none when lo is not positive. */
export function logTickValues(
	lo: number,
	hi: number,
	mantissas: readonly number[],
): number[] {
	const ticks: number[] = [];
	if (!(lo > 0)) return ticks;
	for (
		let e = Math.floor(Math.log10(lo));
		e <= Math.ceil(Math.log10(hi));
		e++
	) {
		// toPrecision drops float noise such as 3 * 10 ** -3 = 0.0030000000000000005.
		const decade = mantissas.map((m) => Number((m * 10 ** e).toPrecision(12)));
		ticks.push(...decade.filter((tick) => tick >= lo && tick <= hi));
	}
	return ticks;
}

/** Whether each tick label clears the next by MIN_TICK_LABEL_GAP_PX. */
function labelsFit(ticks: readonly number[], x: XScale): boolean {
	return ticks.slice(1).every((tick, i) => {
		const prev = xTickLabelSpan(formatUsd(ticks[i]), x(ticks[i]));
		const next = xTickLabelSpan(formatUsd(tick), x(tick));
		return next.left - (prev.left + prev.width) >= MIN_TICK_LABEL_GAP_PX;
	});
}

/**
 * Width of a short tabular label at the axis font size.
 * ceiling: estimated, not measured; measure the text if labels grow longer
 * than a price or a score, or the axis font changes. The off-scale note
 * leans on it too; it overestimates prose, so the note errs short.
 */
export function textWidth(text: string) {
	return text.length * 8.2;
}
export const TITLE_ROW_RISE_PX = 14;
export const TICK_LABEL_HEIGHT_PX = 18;
/** Height of the axis text above its baseline; tracks the 14px axis font. */
export const TICK_LABEL_ASCENT_PX = 14;
/** Baseline of the x-axis tick labels below the plot. */
export const X_TICK_LABEL_DROP_PX = 24;
/** Gap between the y-axis tick labels and the plot. */
export const Y_TICK_LABEL_GAP_PX = 10;

/** Horizontal extent of an x-axis tick label centred on its tick. */
function xTickLabelSpan(label: string, centerX: number) {
	const width = textWidth(label);
	return { left: centerX - width / 2, width };
}

export function xTickLabelBox(
	label: string,
	centerX: number,
	{ height, margin }: ChartLayout,
): Rect {
	return {
		...xTickLabelSpan(label, centerX),
		top: height - margin.bottom + X_TICK_LABEL_DROP_PX - TICK_LABEL_ASCENT_PX,
		height: TICK_LABEL_HEIGHT_PX,
	};
}

export function yTickLabelBox(
	label: string,
	centerY: number,
	{ margin }: ChartLayout,
): Rect {
	const width = textWidth(label);
	return {
		left: margin.left - Y_TICK_LABEL_GAP_PX - width,
		top: centerY - TICK_LABEL_HEIGHT_PX / 2,
		width,
		height: TICK_LABEL_HEIGHT_PX,
	};
}
