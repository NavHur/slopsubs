import { describe, expect, it } from "vite-plus/test";
import { plans as sold } from "#/data";
import type { Plan } from "#/domain/model";
import {
	fable,
	opus,
	plan,
	recommend,
	reported,
	sonnet,
} from "#/domain/recommend-test-fixtures";
import { type FitSearch, fitInputs, fitWorkload } from "./fit";
import { AUTO, DEFAULT_PLANS, type Picks } from "./linkedPicks";
import { drawnFamilies, pickedPlans } from "./picks";

/** A vendor's plan at a monthly price, by how much Opus a week it holds at API
 * prices; null when nobody knows. */
function offer(vendor: string, usd: number, weeklyUsd: number | null): Plan {
	return plan(`${vendor}-${usd}`, {
		vendor,
		monthlyPriceUsd: usd,
		reportedCap: weeklyUsd === null ? null : reported({ [opus]: weeklyUsd }),
	});
}

/** What a week of Opus compares among some offers. */
function picksFor(
	plans: readonly Plan[],
	fit: FitSearch,
	picks: Picks = AUTO,
): string[] {
	const inputs = fitInputs({ among: [opus], unit: "apiUsd", ...fit });
	const result = recommend(plans, fitWorkload(inputs));
	return pickedPlans(picks, { plans, result, have: inputs.have }).map(
		({ id }) => id,
	);
}

const OFFERS = [
	offer("a", 20, 300),
	offer("a", 100, 1500),
	offer("b", 20, 100),
	offer("b", 90, 900),
	offer("c", 25, 50),
	offer("c", 200, 2000),
	offer("d", 20, 10),
	offer("e", 20, null),
];

describe("the plans the page picks", () => {
	it("are the cheapest that holds the week, beside the two vendors that give most for about its price", () => {
		expect(picksFor(OFFERS, { amount: 250 })).toEqual(["a-20", "b-20", "c-25"]);
		expect(picksFor(OFFERS, { amount: 1000 })).toEqual([
			"a-100",
			"b-90",
			"c-25",
		]);
	});

	it("start from what comes closest, once no plan holds the week", () => {
		expect(picksFor(OFFERS, { amount: 5000 })).toEqual([
			"a-100",
			"b-90",
			"c-200",
		]);
	});

	it("take the larger of a vendor's two plans that are as near in price", () => {
		const plans = [
			offer("a", 20, 300),
			offer("b", 10, 40),
			offer("b", 30, 90),
			offer("c", 25, 50),
		];
		expect(picksFor(plans, { amount: 250 })).toEqual(["a-20", "b-30", "c-25"]);
	});

	it("are filled up with the nearest prices while few vendors run the week", () => {
		const plans = [
			offer("a", 20, 300),
			offer("a", 100, 1500),
			offer("a", 200, 3000),
			offer("b", 60, 90),
			offer("b", 300, 900),
		];
		expect(picksFor(plans, { amount: 250 })).toEqual(["a-20", "a-100", "b-60"]);
		const lone = plans.slice(0, 2);
		expect(picksFor(lone, { amount: 250 })).toEqual(["a-20", "a-100"]);
	});

	it("show what would hold the week over a budget, beside plans within it", () => {
		expect(picksFor(OFFERS, { amount: 1000, budget: 50 })).toEqual([
			"a-100",
			"b-20",
			"c-25",
		]);
	});
});

describe("the plans the page picks in a case of its own", () => {
	it("take the cheaper of two vendors' plans that hold the same", () => {
		const plans = [
			offer("a", 100, 1500),
			offer("b", 90, 900),
			offer("c", 20, 50),
			offer("d", 110, 50),
		];
		expect(picksFor(plans, { amount: 1000 })).toEqual([
			"a-100",
			"b-90",
			"c-20",
		]);
	});

	it("have the visitor's own plan among them", () => {
		expect(picksFor(OFFERS, { amount: 250, have: "d-20" })).toEqual([
			"a-20",
			"b-20",
			"c-25",
			"d-20",
		]);
		expect(picksFor(OFFERS, { amount: 250, have: "a-20" })).toEqual([
			"a-20",
			"b-20",
			"c-25",
		]);
	});

	it("are three vendors' cheapest when no plan's size is known", () => {
		const unsized = [
			offer("a", 20, null),
			offer("a", 10, null),
			offer("b", 30, null),
			offer("c", 15, null),
			offer("d", 99, null),
		];
		expect(picksFor(unsized, { amount: 250 })).toEqual([
			"a-10",
			"b-30",
			"c-15",
		]);
	});

	it("are three that everyone gets while the week has no models", () => {
		expect(picksFor(sold, { among: [] }).toSorted()).toEqual(
			[...DEFAULT_PLANS].toSorted(),
		);
	});
});

describe("the plans a visitor picked", () => {
	it("stand in the list's order, without one that is no longer sold", () => {
		expect(picksFor(OFFERS, { amount: 250 }, ["c-25", "gone", "a-20"])).toEqual(
			["a-20", "c-25"],
		);
	});

	it("stay as they are, with the visitor's own plan or without", () => {
		expect(picksFor(OFFERS, { amount: 250, have: "d-20" }, ["a-20"])).toEqual([
			"a-20",
		]);
		expect(picksFor(OFFERS, { amount: 250 }, [])).toEqual([]);
	});
});

describe("the models the charts draw", () => {
	it("are the week's, in the model list's order", () => {
		expect(drawnFamilies(AUTO, { models: [sonnet, fable] })).toEqual([
			fable,
			sonnet,
		]);
	});

	it("are a link's own, where it names some", () => {
		expect(drawnFamilies([opus, "gone"], { models: [sonnet] })).toEqual([opus]);
	});
});
