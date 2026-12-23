import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { PlanIdSchema } from "../src/domain/model.ts";
import { describeEndingSoon, endingSoon } from "./offer-expiry.ts";

const TODAY = "2026-11-28";
const planId = Schema.decodeSync(PlanIdSchema)("plan");
function promotion(endsOn: string) {
	return {
		summary: "A discounted rate",
		endsOn,
		url: "https://example.com/promo",
	};
}

describe("endingSoon", () => {
	it("warns once per plan to remove a shared usage promotion", () => {
		const promo = { ...promotion(TODAY), usageFactor: 2 };
		const warnings = endingSoon(
			[],
			[{ id: planId, promotionByFamily: { alpha: promo, beta: { ...promo } } }],
			TODAY,
		).map(describeEndingSoon);
		expect(warnings).toEqual([
			expect.stringContaining("Remove usagePromotion"),
		]);
		expect(warnings[0]).not.toContain("new rates");
	});
	it.each([
		["2026-11-27", -1, false],
		["2026-11-28", 0, true],
		["2026-12-05", 7, true],
		["2026-12-06", 8, false],
	] as const)(
		"checks both kinds ending %s (%d days away)",
		(endsOn, daysLeft, warns) => {
			const result = endingSoon(
				[{ planId, offerEndsOn: endsOn }],
				[{ id: planId, promotionByFamily: { alpha: promotion(endsOn) } }],
				TODAY,
			);
			expect(result).toEqual(
				warns
					? [
							{ kind: "offer", planId, endsOn, daysLeft },
							{ kind: "promo", planId, family: "alpha", endsOn, daysLeft },
						]
					: [],
			);
		},
	);
});

describe("endingSoon across plans", () => {
	it("lists shipped offers and promotions soonest first", () => {
		const result = endingSoon(
			[
				{ planId, offerEndsOn: "2026-12-05" },
				{ planId: "unshipped", offerEndsOn: TODAY },
			],
			[
				{
					id: planId,
					promotionByFamily: {
						alpha: promotion("2026-12-01"),
						beta: promotion(TODAY),
					},
				},
			],
			TODAY,
		);
		expect(result).toEqual([
			{ kind: "promo", planId, family: "beta", endsOn: TODAY, daysLeft: 0 },
			{
				kind: "promo",
				planId,
				family: "alpha",
				endsOn: "2026-12-01",
				daysLeft: 3,
			},
			{ kind: "offer", planId, endsOn: "2026-12-05", daysLeft: 7 },
		]);
	});

	it("has no warnings for an empty or nonmatching set", () => {
		expect(endingSoon([], [], TODAY)).toEqual([]);
		expect(
			endingSoon(
				[{ planId: "unshipped", offerEndsOn: TODAY }, { planId }],
				[{ id: planId, promotionByFamily: {} }],
				TODAY,
			),
		).toEqual([]);
	});
});

it("keeps the research path plain in the console warning", () => {
	expect(
		describeEndingSoon({ kind: "offer", planId, endsOn: TODAY, daysLeft: 0 }),
	).toContain("research/plans/<vendor>.json");
});
