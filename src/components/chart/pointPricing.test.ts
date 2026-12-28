import { describe, expect, it } from "vite-plus/test";
import type { Plan } from "#/domain/model";
import type { ValuePoint, WeeklyAllowance } from "#/domain/value";
import { testPlan } from "../testPlan";
import { capNotes, pricedOn } from "./pointPricing";
import { point } from "./valueFixtures";

const SIZE = { apiUsd: 100, capApiUsd: 100, share: 1, fillsFaster: null };
const ESTIMATED: WeeklyAllowance = {
	...SIZE,
	basis: "estimated",
	source: "Reported multiple",
	by: "Reporter",
};
const PUBLISHED: WeeklyAllowance = {
	...SIZE,
	basis: "published",
	source: "$100 a week",
};

/** `point` on Test Plan, which has this allowance. */
function planPoint(
	allowance: WeeklyAllowance,
	overrides: Partial<Plan> = {},
): ValuePoint {
	const plan = testPlan(overrides);
	return {
		...point,
		pricing: { kind: "plan", plan, allowance, valueMultiple: 20 },
	};
}

const promoted = planPoint(ESTIMATED, {
	promotionByFamily: {
		[point.benchmark.family]: {
			summary: "Double usage",
			endsOn: "2027-01-03",
			url: "https://example.com/promo",
			usageFactor: 2,
		},
	},
});

describe("how a point is paid for", () => {
	it("is its plan and how the plan's cap is known", () => {
		expect(pricedOn(planPoint(ESTIMATED), "API")).toBe(
			"Test Plan, estimated cap",
		);
		expect(pricedOn(planPoint(PUBLISHED), "API")).toBe(
			"Test Plan, published cap",
		);
	});

	it("is what the caller calls API prices, for a point at those", () => {
		expect(pricedOn(point, "Pay per token (API)")).toBe("Pay per token (API)");
	});
});

describe("the notes in a point's name", () => {
	it("say how its cap is known, and that a promotion counts", () => {
		expect(capNotes(planPoint(PUBLISHED))).toEqual(["published cap"]);
		expect(capNotes(promoted)).toEqual(["estimated cap", "usage promotion"]);
	});

	it("are none at API prices, which have no cap", () => {
		expect(capNotes(point)).toEqual([]);
	});
});
