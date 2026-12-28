import { describe, expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import { hasCost } from "#/domain/cost";
import { requireValue } from "#/lib/requireValue";
import { type FitSearch, fitInputs } from "./fit";
import { ENTRY_RANGE } from "./numberEntry";
import {
	type MeasuredWeek,
	measuredWeek,
	roundAmount,
	switchUnit,
	type UnitSwitch,
	type WeekUnit,
} from "./weekUnit";

/** A model both benchmarks cost at high effort, whatever the data holds. */
const model = requireValue(
	leaderboards.intelligence.models.find(
		(run) =>
			run.effort === "high" &&
			hasCost(run) &&
			leaderboards.omniscience.models.some(
				(other) =>
					other.family === run.family &&
					other.effort === run.effort &&
					hasCost(other),
			),
	),
	"a model both benchmarks cost at high effort",
);

function week(fit: FitSearch): MeasuredWeek {
	const inputs = fitInputs({ models: [model.family], ...fit });
	return measuredWeek(inputs, "intelligence");
}

/** The amounts shown as the week moves through `units`, each from the last. */
function through(start: MeasuredWeek, units: readonly WeekUnit[]): number[] {
	let last: UnitSwitch | null = null;
	let shown = start;
	const amounts: number[] = [];
	for (const unit of units) {
		last = switchUnit(shown, unit, last);
		shown = last.shown;
		amounts.push(shown.inputs.amount);
	}
	return amounts;
}

it("rounds an amount to two digits, and to whole tasks from one up", () => {
	expect(roundAmount(1249, "apiUsd")).toBe(1200);
	expect(roundAmount(1.34, "apiUsd")).toBe(1.3);
	expect(roundAmount(1.34, "tasks")).toBe(1);
	expect(roundAmount(0.134, "tasks")).toBe(0.13);
});

describe("a change of unit", () => {
	it("measures the same week in tasks, at what one costs", () => {
		const { shown } = switchUnit(week({ amount: 250 }), "intelligence", null);
		const tasks = 250 / requireValue(model.costPerTaskUsd, "its cost");
		expect(shown.unit).toBe("intelligence");
		expect(shown.inputs).toMatchObject({
			unit: "tasks",
			amount: roundAmount(tasks, "tasks"),
		});
	});

	it("brings back the exact amount, straight or through a benchmark", () => {
		const start = week({ amount: 685 });
		expect(through(start, ["intelligence", "apiUsd"]).at(-1)).toBe(685);
		expect(
			through(start, ["intelligence", "omniscience", "apiUsd"]).at(-1),
		).toBe(685);
		const [once, , twice] = through(start, [
			"omniscience",
			"intelligence",
			"omniscience",
		]);
		expect(twice).toBe(once);
	});

	it("starts at the unit's default week without a cost to convert at", () => {
		const unpriced = week({ models: ["no-such-model"], amount: 685 });
		expect(through(unpriced, ["intelligence", "apiUsd"])).toEqual([50, 685]);
	});

	it("stays within the amounts the page takes", () => {
		const start = week({ amount: ENTRY_RANGE.maximum });
		for (const amount of through(start, ["intelligence", "omniscience"]))
			expect(amount).toBeLessThanOrEqual(ENTRY_RANGE.maximum);
	});
});

describe("a change of unit after the week has changed", () => {
	const first = switchUnit(week({ amount: 685 }), "intelligence", null);

	/** Dollars again, after the visitor changes the week of tasks. */
	function backWith(patch: Partial<MeasuredWeek["inputs"]>) {
		const inputs = { ...first.shown.inputs, ...patch };
		return switchUnit({ ...first.shown, inputs }, "apiUsd", first).shown.inputs;
	}

	it("starts from the week that is on screen", () => {
		const { amount } = first.shown.inputs;
		expect(backWith({ amount: amount * 2 }).amount / (685 * 2)).toBeCloseTo(
			1,
			1,
		);
	});

	it("still comes back to the amount set when only the budget changed", () => {
		expect(backWith({ budget: 50 })).toMatchObject({ amount: 685, budget: 50 });
	});
});
