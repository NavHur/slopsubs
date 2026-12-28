import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import type { Plan } from "#/domain/model";
import { recommendPlans } from "#/domain/recommend";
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
} from "#/domain/recommend-test-fixtures";
import { fitInputs, fitWorkload, planValues } from "./fit";
import { leftOut } from "./leftOut";
import {
	packShelves,
	promotedUntil,
	shelfBoxes,
	shelfFinding,
	shelfPlaces,
	shelvedPlans,
} from "./shelf";

function idsOf(plans: readonly { plan: Plan }[]): string[] {
	return plans.map((each) => each.plan.id);
}

/** How these plans do on a week of Opus in API-priced dollars. */
function weighed(plans: readonly Plan[], week: number, budget?: number) {
	return ranked(
		recommend(plans, {
			...apiUsd(week, [opus]),
			monthlyBudgetUsd: budget ?? null,
		}),
	);
}

function verdictsOn(plans: readonly Plan[], week: number) {
	return shelvedPlans(weighed(plans, week), null, null);
}

describe("the plans on the shelves", () => {
	it("are the ones that hold the week and the ones too small, by price", () => {
		expect(idsOf(verdictsOn([max, big, pro], 500))).toEqual([
			"pro",
			"big",
			"max",
		]);
	});

	it("include the answer when it is over the budget, and only once", () => {
		const over = weighed([max, pro], 1000, 30);
		expect(idsOf(shelvedPlans(over, over.cheapestOverBudget, null))).toEqual([
			"pro",
			"max",
		]);
		const within = weighed([max, pro], 250);
		expect(idsOf(shelvedPlans(within, within.fits[0], null))).toEqual([
			"pro",
			"max",
		]);
	});
});

describe("the visitor's own plan over the budget", () => {
	it("is on the shelves, with what the rest of its week costs", () => {
		const own = shelvedPlans(weighed([max, pro], 1000, 30), null, max.id);
		expect(idsOf(own)).toEqual(["pro", "max"]);
		const short = shelvedPlans(weighed([max, pro], 5000, 30), null, max.id);
		const [, dear] = short;
		if (dear.kind !== "short") throw new Error("expected max to run out");
		// 70% of $5,000 a week over a month, less the plan's $100 of credit.
		expect(dear.restUsdPerMonth).toBeCloseTo(15_066.67, 1);
	});

	it("isn't listed as left out", () => {
		const result = weighed([max, pro], 250, 30);
		expect(leftOut(result, { any: false, have: max.id })).toEqual([]);
		expect(leftOut(result, { any: false, have: null })).toEqual([
			"Over your budget: max.",
		]);
	});
});

describe("the boxes", () => {
	it("are drawn by area, on the scale of the largest", () => {
		const caps = verdictsOn([pro, max], 250).map(({ weeks }) => weeks * 250);
		const [small, large] = shelfBoxes(verdictsOn([pro, max], 250));
		expect(large.side).toBe(1);
		expect(small.side ** 2).toBeCloseTo(caps[0] / caps[1], 6);
	});

	it("hold still as the week grows, while the red in them does", () => {
		const [before, after] = [250, 1000].map((week) =>
			shelfBoxes(verdictsOn([pro, max], week)),
		);
		for (const [i, { side }] of after.entries())
			expect(side).toBeCloseTo(before[i].side, 6);
		// Four times the work is twice the side of its square.
		expect(after[1].red).toBeCloseTo(before[1].red * 2, 6);
	});

	it("are red all over once they are too small for the week", () => {
		const [small, large] = shelfBoxes(verdictsOn([pro, max], 1000));
		expect(small.red).toBe(small.side);
		expect(large.red).toBeLessThan(large.side);
	});
});

describe("the shelves", () => {
	const { models: points } = leaderboards.intelligence;
	const workload = fitWorkload(fitInputs({ any: true, amount: 250 }));
	const site = ranked(
		Effect.runSync(
			recommendPlans({ plans: planValues(true), points, workload }),
		),
	);
	const boxes = shelfBoxes(shelvedPlans(site, null, null));
	const shelves = packShelves(boxes);

	it("hold every box once, in order", () => {
		expect(shelves.flatMap((shelf) => shelf.boxes)).toEqual(boxes);
	});

	it("start afresh at $50 and at $150 a month", () => {
		const prices = [30, 49.99, 50, 149, 150].map((monthlyPriceUsd) =>
			plan(`at-${monthlyPriceUsd}`, {
				monthlyPriceUsd,
				reportedCap: reported({ [opus]: 300 }),
			}),
		);
		const packed = packShelves(shelfBoxes(verdictsOn(prices, 250)));
		expect(packed.map((shelf) => shelf.boxes.length)).toEqual([2, 2, 1]);
	});

	it("give each box a place at least as wide as it needs, within the shelf", () => {
		for (const shelf of shelves) {
			const places = shelfPlaces(shelf);
			const all = places.reduce((sum, place) => sum + place, 0);
			expect(all).toBeLessThanOrEqual(1 + 1e-9);
			for (const [i, place] of places.entries())
				expect(place).toBeGreaterThanOrEqual(shelf.needs[i]);
		}
	});
});

describe("what the shelves show", () => {
	const twin = plan("twin", { reportedCap: reported({ [opus]: 750 }) });
	const large = plan("large", {
		monthlyPriceUsd: 100,
		reportedCap: reported({ [opus]: 60_000 }),
	});

	it("is how far apart the boxes at the answer's price are", () => {
		const plans = verdictsOn([pro, twin, max, large], 250);
		expect(shelfFinding(plans, plans[0])).toBe(
			"At $20 a month, one box holds about 2.5 times as much as another.",
		);
	});

	it("names both prices where they are cents apart", () => {
		const cheaper = { ...twin, monthlyPriceUsd: 19.99 };
		const plans = verdictsOn([pro, cheaper], 250);
		expect(shelfFinding(plans, plans[0])).toBe(
			"At $19.99 or $20 a month, one box holds about 2.5 times as much as another.",
		);
	});

	it("is where they are furthest apart when the answer has no such price", () => {
		const plans = verdictsOn([pro, twin, max, large], 250);
		expect(shelfFinding(plans, null)).toBe(
			"At $100 a month, one box holds about 39 times as much as another.",
		);
	});

	it("is that the price doesn't tell, when no two at one price differ much", () => {
		const plans = verdictsOn([pro, big, max], 250);
		expect(shelfFinding(plans, null)).toBe(
			"The price doesn't tell you the size of the box.",
		);
	});
});

describe("promotedUntil", () => {
	it("is the day a promotion behind the box's size ends", () => {
		const promoted = plan("promoted", {
			reportedCap: reported({ [opus]: 300 }),
			promotionByFamily: {
				[opus]: {
					summary: "Double usage",
					endsOn: "2027-01-03",
					url: "https://example.com/promo",
					usageFactor: 2,
				},
			},
		});
		const [verdict, other] = verdictsOn([promoted, max], 250);
		expect(promotedUntil(verdict)).toBe("Promo until Jan 3");
		expect(promotedUntil(other)).toBeNull();
	});
});
