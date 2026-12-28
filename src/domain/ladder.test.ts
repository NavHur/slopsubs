import { describe, expect, it } from "vite-plus/test";
import { type LadderStep, priceLadder } from "./ladder";
import type { Plan } from "./model";
import type { RankedRecommendation } from "./recommend";
import {
	apiUsd,
	big,
	max,
	opus,
	plan,
	pro,
	ranked,
	recommend,
	reported,
	small,
} from "./recommend-test-fixtures";

function reaches({ fits, short }: RankedRecommendation) {
	return [...fits, ...short];
}

/** Each step as what covers it and the API-priced dollars a week it ends at. */
function ladder(plans: readonly Plan[], week = 10) {
	const result = ranked(recommend(plans, apiUsd(week, [opus])));
	return dollars(priceLadder(reaches(result), result.apiUsdPerMonth), week);
}

function dollars(steps: readonly LadderStep[], week: number) {
	return steps.map(({ plan: covers, to }) => [
		covers?.id ?? "per token",
		Number((to * week).toFixed(2)),
	]);
}

describe("priceLadder", () => {
	it("hands over to the next plan by price where one runs out", () => {
		// $20 a month buys $4.62 a week per token; Max adds $23.08 a week of credit.
		expect(ladder([max, pro])).toEqual([
			["per token", 4.62],
			["pro", 300],
			["max", 1523.08],
		]);
	});

	it("is the same ladder whatever week it is asked for", () => {
		expect(ladder([max, pro], 3)).toEqual(ladder([max, pro], 4000));
	});

	it("goes back to paying per token until a dearer plan's price pays off", () => {
		expect(ladder([small, big])).toEqual([
			["per token", 2.31],
			["small", 6],
			["per token", 9.23],
			["big", 300],
		]);
	});

	it("leaves out a plan a cheaper one outlasts", () => {
		expect(ladder([pro, big])).toEqual([
			["per token", 4.62],
			["pro", 300],
		]);
	});

	it("pays per token as far as a plan that never pays off reaches", () => {
		const thin = plan("thin", {
			monthlyPriceUsd: 10,
			reportedCap: reported({ [opus]: 1 }),
		});
		expect(ladder([thin])).toEqual([["per token", 1]]);
	});

	it("has no step when no plan can be sized", () => {
		expect(priceLadder([], 100)).toEqual([]);
	});
});

describe("priceLadder's step ends", () => {
	it("are at a plan's cap, or at the price where the next plan pays off", () => {
		const result = ranked(recommend([small, big], apiUsd(10, [opus])));
		const steps = priceLadder(reaches(result), result.apiUsdPerMonth);
		expect(steps.map((step) => step.cappedBy?.plan.id ?? "a price")).toEqual([
			"a price",
			"small",
			"a price",
			"big",
		]);
	});
});

describe("priceLadder with two plans at one price", () => {
	it("gives the step to the one that covers more, however they are listed", () => {
		const roomier = plan("roomier", { reportedCap: reported({ [opus]: 900 }) });
		const expected = [
			["per token", 4.62],
			["roomier", 900],
		];
		expect(ladder([pro, roomier])).toEqual(expected);
		expect(ladder([roomier, pro])).toEqual(expected);
	});
});
