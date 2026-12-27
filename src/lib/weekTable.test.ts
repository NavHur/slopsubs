import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import {
	type RankedRecommendation as Ranked,
	recommendPlans,
} from "#/domain/recommend";
import {
	apiUsd,
	max,
	opus,
	pro,
	ranked,
	recommend,
} from "#/domain/recommend-test-fixtures";
import { type FitInputs, fitInputs, fitWorkload, planValues } from "./fit";
import { weekAnswer } from "./weekCopy";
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

/** The site's own table around a week. */
function tableAround(inputs: FitInputs) {
	return weekTable({ plans, points, inputs, result: resultOf(inputs) });
}

/** The sizes on screen, with the week's own, where there is only this much
 * room. */
function shownIn(rooms: readonly ColumnRoom[], own: number): number[] {
	return sizesWith(own, 7269)
		.filter(({ room }) => rooms.includes(room))
		.map(({ amount }) => amount);
}

/** What the front page answers a week with: a plan, paying per token, or null
 * when no plan holds it. */
function frontPageAnswer(week: FitInputs): string | null {
	const { name, verdict } = weekAnswer(resultOf(week), week, "Index");
	if (name === "Pay per token") return "api";
	return verdict?.kind === "fits" ? verdict.plan.id : null;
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

describe("the site's plans against every size of week", () => {
	const inputs = fitInputs({ any: true, amount: 600, budget: 5 });
	const { columns, plans: rows } = tableAround(inputs);

	it("have a box in every column, cheapest plan first", () => {
		expect(rows.length).toBeGreaterThan(0);
		for (const { boxes } of columns)
			expect([...boxes.keys()].toSorted()).toEqual(
				rows.map(({ id }) => id).toSorted(),
			);
		const prices = rows.map((plan) => plan.monthlyPriceUsd);
		expect(prices).toEqual(prices.toSorted((a, b) => a - b));
	});

	it("are marked as the front page answers that week, on any budget", () => {
		const marks = columns.map(({ cheapest }) => cheapest);
		const answers = columns.map(({ amount }) =>
			frontPageAnswer({ ...inputs, amount, budget: null }),
		);
		expect(marks).toEqual(answers);
		expect(marks.at(-1)).toBeNull();
	});

	it("hold less of a week the larger it is", () => {
		for (const { id } of rows) {
			const weeks = columns.map(({ boxes }) => boxes.get(id)?.weeks ?? 0);
			expect(weeks).toEqual(weeks.toSorted((a, b) => b - a));
		}
	});
});

it("counts a week in tasks as the front page does", () => {
	const inputs = fitInputs({ any: true, unit: "tasks", amount: 40 });
	const { columns } = tableAround(inputs);
	const own = columns.find((column) => column.own);
	expect(own?.amount).toBe(40);
	expect(own?.apiUsdPerMonth).toBeCloseTo(resultOf(inputs).apiUsdPerMonth, 6);
});

describe("roomWords", () => {
	it("say what is left in a box, or how much of the week it holds", () => {
		const { fits, short } = ranked(recommend([pro, max], apiUsd(600, [opus])));
		expect(roomWords(fits[0])).toBe("60% left");
		expect(roomWords(short[0])).toBe("holds 50%");
	});
});
