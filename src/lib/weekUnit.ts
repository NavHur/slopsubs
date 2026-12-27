import { Effect, Equal } from "effect";
import { leaderboards } from "#/data";
import type { BenchmarkId } from "#/domain/enums";
import { recommendPlans } from "#/domain/recommend";
import { WEEKS_PER_MONTH } from "#/domain/value";
import {
	DEFAULT_AMOUNT,
	type FitInputs,
	type FitUnit,
	fitInputs,
	fitWorkload,
	OPENING_FIT,
} from "./fit";
import { inEntryRange } from "./numberEntry";

/** What a week is measured in: API-priced dollars, or one benchmark's tasks. */
export type WeekUnit = "apiUsd" | BenchmarkId;

/** A week, and what its amount counts. */
export type MeasuredWeek = { inputs: FitInputs; unit: WeekUnit };

/** A week as the visitor set it, and as the last change of unit shows it. */
export type UnitSwitch = { set: MeasuredWeek; shown: MeasuredWeek };

/** The week with its unit: `benchmark` is what a week of tasks counts. */
export function measuredWeek(
	inputs: FitInputs,
	benchmark: BenchmarkId,
): MeasuredWeek {
	return { inputs, unit: inputs.unit === "tasks" ? benchmark : "apiUsd" };
}

/** Two significant digits, and whole tasks from one task up. */
export function roundAmount(amount: number, unit: FitUnit): number {
	const round = Number(amount.toPrecision(2));
	return unit === "tasks" && round >= 1 ? Math.round(round) : round;
}

/** The API-priced dollars one of `unit` stands for, for the week's models at
 * its effort; null when the benchmark has no cost for them. */
function apiUsdPerUnit(inputs: FitInputs, unit: WeekUnit): number | null {
	if (unit === "apiUsd") return 1;
	const oneTask = Effect.runSync(
		recommendPlans({
			plans: [],
			points: leaderboards[unit].models,
			workload: fitWorkload({ ...inputs, unit: "tasks", amount: 1 }),
		}),
	);
	return oneTask.kind === "ranked"
		? oneTask.apiUsdPerMonth / WEEKS_PER_MONTH
		: null;
}

/** The week's amount in another unit, or that unit's default week when either
 * one has no price to convert at. */
function amountIn({ inputs, unit }: MeasuredWeek, to: WeekUnit) {
	if (to === unit) return { unit: inputs.unit, amount: inputs.amount };
	const toUnit = to === "apiUsd" ? "apiUsd" : "tasks";
	const [fromUsd, toUsd] = [unit, to].map((u) => apiUsdPerUnit(inputs, u));
	const amount =
		fromUsd === null || toUsd === null
			? DEFAULT_AMOUNT[toUnit]
			: roundAmount((inputs.amount * fromUsd) / toUsd, toUnit);
	return { unit: toUnit, amount: inEntryRange(amount) } as const;
}

/** Whether two weeks hold the same work, whatever is paid for it. */
function isSameWork(a: MeasuredWeek, b: MeasuredWeek): boolean {
	const [one, other] = [a, b].map(({ inputs, unit }) => ({
		inputs: { ...inputs, budget: null, have: null },
		unit,
	}));
	return Equal.equals(one, other);
}

const EXAMPLE: MeasuredWeek = {
	inputs: fitInputs(OPENING_FIT),
	unit: "apiUsd",
};

/** Whether a week is still the work that the page opens on. */
export function isExampleWeek(week: MeasuredWeek): boolean {
	return isSameWork(week, EXAMPLE);
}

/**
 * Measures the same week in another unit. The amount it shows is rounded, so
 * while nobody changes that week, the next switch starts from the one that was
 * set: going back and forth brings back the same amount.
 */
export function switchUnit(
	week: MeasuredWeek,
	to: WeekUnit,
	last: UnitSwitch | null,
): UnitSwitch {
	const set = last && isSameWork(last.shown, week) ? last.set : week;
	return {
		set,
		shown: { inputs: { ...week.inputs, ...amountIn(set, to) }, unit: to },
	};
}
