import { printedScore, SCORE_DECIMALS } from "#/domain/rounding";

/** Two significant digits, never in exponent form. */
const smallFormat = new Intl.NumberFormat("en-US", {
	maximumSignificantDigits: 2,
});

/** Dollar amounts with enough precision to tell sub-cent tasks apart. */
export function formatUsd(value: number): string {
	if (value >= 100) return `$${Math.round(value).toLocaleString("en-US")}`;
	if (value >= 1) return `$${Number(value.toFixed(2))}`;
	return `$${smallFormat.format(Number(value.toPrecision(2)))}`;
}

/** An amount in a sentence keeps both its cents: "$5.2" reads "$5.20". */
function withCents(dollars: string): string {
	return dollars.replace(/\.\d$/, (tenths) => `${tenths}0`);
}

/** `formatUsd` for a sentence. */
export function formatCost(value: number): string {
	return withCents(formatUsd(value));
}

const decimalFormats = new Map<number, Intl.NumberFormat>();

/** Dollars in a sentence, to at most `maxDecimals` places. */
export function formatUsdTo(value: number, maxDecimals: number): string {
	let format = decimalFormats.get(maxDecimals);
	if (!format) {
		format = new Intl.NumberFormat("en-US", {
			maximumFractionDigits: maxDecimals,
		});
		decimalFormats.set(maxDecimals, format);
	}
	return withCents(`$${format.format(value)}`);
}

const budgetFormat = new Intl.NumberFormat("en-US", {
	// Enough to tell any two numbers apart.
	maximumSignificantDigits: 17,
});

/** A budget as given: rounding to cents could make 19.999 read as $20. */
export function formatBudget(value: number): string {
	return withCents(`$${budgetFormat.format(value)}`);
}

/** How far above a whole number of steps a limit may divide by rounding alone. */
const STEP_SLACK = 1e-6;

/** The step between two-digit numbers near `value`. */
function twoDigitStep(value: number): number {
	return 10 ** (Math.floor(Math.log10(value)) - 1);
}

function lastStepUnder(limit: number, step: number): number {
	return (Math.ceil(limit / step - STEP_SLACK) - 1) * step;
}

/** An amount under `limit` that `formatCost` prints as it is. */
export function costUnder(limit: number): number {
	if (limit >= 100) return lastStepUnder(limit, 1);
	return lastStepUnder(limit, limit >= 1 ? 0.01 : twoDigitStep(limit));
}

/** A count under `limit` that `formatCount` prints as it is. */
export function countUnder(limit: number): number {
	// Three digits from a thousand up, one step finer than two.
	if (limit >= 1000) return lastStepUnder(limit, twoDigitStep(limit) / 10);
	return lastStepUnder(limit, limit >= 10 ? 1 : twoDigitStep(limit));
}

/** A price, which keeps its cents however large: "$199.99". */
export function formatPrice(value: number): string {
	return formatUsdTo(value, 2);
}

export function formatMultiple(value: number): string {
	return value >= 10 ? `${Math.round(value)}×` : `${value.toFixed(1)}×`;
}

const DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	year: "numeric",
	// The same day on the server that prerenders and in every visitor's zone.
	timeZone: "UTC",
});

/** "Oct 13, 2026" for an ISO timestamp. */
export function formatDay(iso: string): string {
	return DAY_FORMAT.format(new Date(iso));
}

/** "Oct 13", for a day so near that its year goes without saying. */
export function formatShortDay(iso: string): string {
	return formatDay(iso).replace(/, \d+$/, "");
}

/** An intelligence index score, to the tenth the benchmark reports. */
export function formatIntelligence(value: number): string {
	return printedScore(value).toFixed(SCORE_DECIMALS);
}

/** A percentage score, to the tenth: "45.5%". */
export function formatPercent(value: number): string {
	return `${printedScore(value).toFixed(SCORE_DECIMALS)}%`;
}

const compactCount = new Intl.NumberFormat("en-US", {
	notation: "compact",
	maximumSignificantDigits: 3,
});

/** From here up a cost is too long for a narrow column. */
const LONG_COST_USD = 100_000;

/** `formatCost` for a narrow column: "$5,000", and "$123K" once it is long. */
export function formatShortCost(value: number): string {
	return value < LONG_COST_USD
		? formatCost(value)
		: `$${compactCount.format(value)}`;
}

/** Token counts at a glance: 850, 38.1K, 1.23M. */
export function formatTokens(value: number): string {
	return compactCount.format(value);
}

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const MINUTES_PER_HOUR = 60;

/**
 * A task's duration: to the second under an hour ("42s", "11m 51s"), to the
 * minute from an hour up ("1h 5m").
 */
export function formatDuration(seconds: number): string {
	const whole = Math.round(seconds);
	if (whole < SECONDS_PER_MINUTE) return `${whole}s`;
	if (whole < SECONDS_PER_HOUR) {
		return `${Math.floor(whole / SECONDS_PER_MINUTE)}m ${whole % SECONDS_PER_MINUTE}s`;
	}
	const totalMinutes = Math.round(whole / SECONDS_PER_MINUTE);
	return `${Math.floor(totalMinutes / MINUTES_PER_HOUR)}h ${totalMinutes % MINUTES_PER_HOUR}m`;
}

/** A count of tasks: 0.4, 38, 1.2K. */
export function formatCount(value: number): string {
	// Rounding first keeps 999.6 on the thousands branch, as "1K".
	if (Math.round(value) >= 1000) return compactCount.format(value);
	if (value >= 10) return String(Math.round(value));
	return String(Number(value.toPrecision(2)));
}

/**
 * How a plan compares with paying per token for the same work, from its value
 * multiple: "2.0× cheaper than API", "Same cost as API".
 */
export function formatApiComparison(valueMultiple: number): string {
	const { factor, same } = ratioFactor(valueMultiple);
	if (same) return "Same cost as API";
	return `${factor} ${valueMultiple > 1 ? "cheaper" : "pricier"} than API`;
}

/**
 * A ratio of either side as a multiple of at least 1: 0.4 and 2.5 are both
 * "2.5×". `same` is true when it rounds to "1.0×".
 */
export function ratioFactor(ratio: number) {
	const factor = formatMultiple(Math.max(ratio, 1 / ratio));
	return { factor, same: factor === formatMultiple(1) };
}

/** The part of a plan's cap a model may use, or undefined for all of it. */
export function formatCapShare(share: number): string | undefined {
	if (share === 1) return undefined;
	return share === 0.5
		? "half the weekly cap"
		: `${Math.round(share * 100)}% of the weekly cap`;
}

/** How much faster a model fills a plan's weekly cap than the plan's model
 * with the largest cap, named `than`: "2.4× faster than Opus 5.5". */
export function formatFasterFill(times: number, than: string): string {
	return `${formatMultiple(times)} faster than ${than}`;
}
