import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import type { Plan } from "#/domain/model";
import {
	type RankedRecommendation as Ranked,
	recommendPlans,
} from "#/domain/recommend";
import {
	apiUsd,
	max,
	opus,
	plan,
	pro,
	ranked,
	recommend,
	reported,
} from "#/domain/recommend-test-fixtures";
import {
	ANY_FAMILIES,
	type FitInputs,
	fitInputs,
	fitWorkload,
	planValues,
} from "./fit";
import { formatCost } from "./format";
import { lineupColumns } from "./lineup";
import { headline } from "./lineupCopy";
import { requireValue } from "./requireValue";
import {
	type ColumnRoom,
	roomWords,
	sizesWith,
	weekSizes,
	weekTable,
} from "./weekTable";

const plans = planValues(true);
const { models: points } = leaderboards.intelligence;

function resultOf(inputs: FitInputs): Ranked {
	const workload = fitWorkload(inputs);
	return ranked(Effect.runSync(recommendPlans({ plans, points, workload })));
}

const ALONE = { compared: [], showsApi: true };

/** The site's own table around a week, with nothing compared. */
function tableAround(inputs: FitInputs) {
	return weekTable(inputs, resultOf(inputs), ALONE);
}

/** The visitor's own column of a table of these plans, for a week of Opus. */
function ownColumn(all: Plan[], amount: number, choice = ALONE) {
	const inputs = fitInputs({ among: [opus], amount });
	const result = ranked(recommend(all, fitWorkload(inputs)));
	return weekTable(inputs, result, choice).columns.find(({ own }) => own);
}

/** The sizes on screen, with the week's own, where there is only this much
 * room. */
function shownIn(rooms: readonly ColumnRoom[], own: number): number[] {
	return sizesWith(own, 7269)
		.filter(({ room }) => rooms.includes(room))
		.map(({ amount }) => amount);
}

/** What the front page answers a week with when it compares every plan: one of
 * them, paying per token, or null when no plan within the budget holds it. */
function frontPageAnswer(inputs: FitInputs): string | null {
	const result = resultOf(inputs);
	const columns = lineupColumns(
		plans.map(({ plan: each }) => each),
		result,
	);
	const page = { columns, inputs, showsApi: true, benchmarkName: "Index" };
	const { named } = headline(result, page);
	const isHeld = result.fits.some((fit) => fit.plan.id === named);
	return named === "api" || isHeld ? named : null;
}

describe("weekSizes", () => {
	it("are ten round ones, the last of them more than any box holds", () => {
		expect(weekSizes(7269)).toEqual([
			10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10_000,
		]);
	});

	it("are whole numbers from 1 when every box is small", () => {
		expect(weekSizes(0)).toEqual([1, 2, 5, 10, 25, 50, 100, 250, 500, 1000]);
	});
});

describe("sizesWith", () => {
	it("puts the visitor's week in its place, once", () => {
		const own = sizesWith(600, 7269).filter((size) => size.own);
		expect(own.map(({ amount }) => amount)).toEqual([600]);
		expect(sizesWith(600, 7269)).toHaveLength(11);
		expect(sizesWith(500, 7269)).toHaveLength(10);
	});

	it("leaves out a round size that would read the same as the week", () => {
		const amounts = sizesWith(250.1, 7269).map(({ amount }) => amount);
		expect(amounts).toContain(250.1);
		expect(amounts).not.toContain(250);
		expect(amounts).toHaveLength(10);
	});

	it.each([0.5, 40, 250, 600, 9000, 1_000_000])(
		"keeps a week of %d on a phone, among four sizes, and three on the smallest",
		(own) => {
			expect(shownIn(["any", "phone"], own)).toHaveLength(4);
			expect(shownIn(["any"], own)).toHaveLength(3);
			expect(shownIn(["any"], own)).toContain(own);
		},
	);

	it("shows more of them the wider the screen", () => {
		expect(shownIn(["any", "phone", "tablet"], 600)).toEqual([
			10, 50, 250, 600, 1000, 5000, 10_000,
		]);
	});
});

const inputs = fitInputs({ any: true, amount: 600 });
const { columns, others: rows } = tableAround(inputs);

describe("the plans in the table", () => {
	it("are the ones with a known cap, cheapest first", () => {
		expect(rows).toHaveLength(resultOf(inputs).reaches.length);
		const prices = rows.map(({ plan: { monthlyPriceUsd } }) => monthlyPriceUsd);
		expect(prices).toEqual(prices.toSorted((a, b) => a - b));
	});

	it("are within the budget, but for the one already paid for", () => {
		const own = requireValue(rows.at(-1), "the dearest plan").plan.id;
		const { others } = tableAround({ ...inputs, budget: 20, have: own });
		const dearer = others.filter((row) => row.plan.monthlyPriceUsd > 20);
		expect(dearer.map((row) => row.plan.id)).toEqual([own]);
		expect(others.length).toBeGreaterThan(1);
	});

	it("aren't the compared ones, which have rows of their own", () => {
		const [first, ...others] = rows;
		const result = resultOf(inputs);
		const compared = lineupColumns([first.plan], result);
		const table = weekTable(inputs, result, { ...ALONE, compared });
		expect(table.others).toEqual(others);
		expect(table.columns).toEqual(columns);
	});
});

describe("the site's plans against every size of week", () => {
	it.each([
		{ ...inputs, budget: 50 },
		{ ...inputs, amount: 1, budget: 4 },
		fitInputs({ any: true, unit: "tasks", amount: 40 }),
		fitInputs({ models: [...ANY_FAMILIES], amount: 90 }),
	])("are marked as the front page answers that week (%#)", (week) => {
		const table = tableAround(week);
		const marks = table.columns.map(({ cheapest }) => cheapest);
		const answers = table.columns.map(({ amount }) =>
			frontPageAnswer({ ...week, amount }),
		);
		expect(marks).toEqual(answers);
		expect(marks.at(-1)).toBeNull();
	});

	it("hold as much of a week of any size as the front page says", () => {
		for (const { amount, ownWeeks } of columns) {
			const { reaches } = resultOf({ ...inputs, amount });
			const weeks = new Map(reaches.map((r) => [r.plan.id, r.weeks]));
			for (const row of rows)
				expect(
					row.weeks / ownWeeks / (weeks.get(row.plan.id) ?? 0),
				).toBeCloseTo(1, 9);
		}
	});
});

describe("what a week costs per token, in the table", () => {
	it("isn't marked when the visitor doesn't compare it", () => {
		expect(ownColumn([pro], 1)?.cheapest).toBe("api");
		const plansOnly = { ...ALONE, showsApi: false };
		expect(ownColumn([pro], 1, plansOnly)?.cheapest).toBe(pro.id);
	});

	it("is over a month, and short enough for a column", () => {
		const week = fitInputs({ any: true, unit: "tasks", amount: 40 });
		const own = tableAround(week).columns.find((column) => column.own);
		const { apiUsdPerMonth } = resultOf(week);
		expect(own).toMatchObject({
			amount: 40,
			perToken: formatCost(apiUsdPerMonth),
		});
		expect(ownColumn([pro], 1_000_000)?.perToken).toBe("$4.33M");
	});

	it("is exact enough to read as less than the plan it is marked over", () => {
		const five = plan("five", {
			monthlyPriceUsd: 4.99,
			reportedCap: reported({ [opus]: 300 }),
		});
		expect(ownColumn([five], 1.151)).toMatchObject({
			cheapest: "api",
			perToken: "$4.988",
		});
	});
});

describe("roomWords", () => {
	it("say what is left in a box, or how much of the week it holds", () => {
		expect(roomWords(2.5)).toBe("60% left");
		expect(roomWords(1)).toBe("0% left");
		expect(roomWords(0.5)).toBe("holds 50%");
	});

	it("count the API credit that comes with a plan, as its box does", () => {
		// $1,500 a week and $100 a month of credit, for a week that takes the cap.
		const { reaches } = ranked(recommend([max], apiUsd(1500, [opus])));
		expect(roomWords(reaches[0].weeks)).toBe("2% left");
	});
});
