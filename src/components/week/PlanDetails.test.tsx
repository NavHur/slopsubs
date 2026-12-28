// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import type { Plan } from "#/domain/model";
import type { CapBasis, PlanFit } from "#/domain/recommend";
import { testPlan } from "../testPlan";
import { PlanDetails, PlanPromotions } from "./PlanDetails";
import { estimated, rarer, usual } from "./weekFixtures";

afterEach(cleanup);

function fit(plan: Plan, basis: CapBasis = "estimated"): PlanFit {
	return {
		kind: "fits",
		plan,
		families: [usual],
		basis,
		weeks: 2,
		creditUsdPerMonth: 0,
	};
}

function links() {
	return screen
		.getAllByRole("link")
		.map((link) => [link.textContent, link.getAttribute("href")]);
}

const PRICING = ["Test Plan: Pricing source", "https://example.com/pricing"];
const CAP = ["Test Plan: Cap source", "https://example.com/report"];
const BOOST = ["Test Plan: Boost source", "https://example.com/boost"];

/** A plan whose estimated cap counts a boost on each of its models. */
function boosted(family = usual): Plan {
	return testPlan({
		reportedCap: {
			...estimated({ [usual]: 30, [rarer]: 10 }),
			boostByFamily: {
				[family]: { factor: 3, url: BOOST[1], note: "Three times the usage" },
			},
		},
		publishedAllowance: {
			url: "https://example.com/allowance",
			basis: "The pricing page",
			apiUsdPerMonthByFamily: { [usual]: 100 },
		},
	});
}

describe("the sources of a plan's figures", () => {
	it.each(["estimated", "measured"] as const)(
		"are its price, its %s cap and the boost the week uses",
		(basis) => {
			render(
				<PlanDetails verdict={fit(boosted(), basis)} pickedModel={false} />,
			);
			expect(links()).toEqual([BOOST, PRICING, CAP]);
			expect(screen.getByText(/^Three times the usage\./)).toBeTruthy();
		},
	);

	it("leave out a boost on a published cap, or on another model", () => {
		render(
			<PlanDetails verdict={fit(boosted(), "published")} pickedModel={false} />,
		);
		expect(links()).not.toContainEqual(BOOST);
		cleanup();
		render(<PlanDetails verdict={fit(boosted(rarer))} pickedModel={false} />);
		expect(links()).not.toContainEqual(BOOST);
	});

	it("are one link when the price and the cap share a page", () => {
		const plan = testPlan({
			reportedCap: { ...estimated({ [usual]: 30 }), url: PRICING[1] },
		});
		render(<PlanDetails verdict={fit(plan)} pickedModel={false} />);
		expect(links()).toEqual([
			["Test Plan: Pricing and cap source", PRICING[1]],
		]);
	});
});

it.each([
	["estimated", "Estimated cap."],
	["published", "Published cap."],
	["measured", "Measured cap."],
] as const)("marks an %s cap as the charts do", (basis, label) => {
	render(<PlanDetails verdict={fit(boosted(), basis)} pickedModel={false} />);
	const mark = screen.getByText(label).parentElement?.querySelector("svg");
	// Half filled only for an estimate; the other two are solid.
	expect(Boolean(mark?.querySelector("[clip-path]"))).toBe(
		basis === "estimated",
	);
});

describe("a promotion behind a plan's figures", () => {
	const promoted = testPlan({
		promotionByFamily: {
			[usual]: {
				summary: "Test bills Opus at 50% off",
				endsOn: "2026-11-30",
				url: "https://example.com/promo",
			},
		},
	});

	it("says until when it runs, and links to its source", () => {
		const { container } = render(<PlanPromotions verdict={fit(promoted)} />);
		expect(container.textContent).toBe(
			"Promo until Nov 30, 2026. Test bills Opus at 50% off. Test Plan: Promo source",
		);
		expect(links()).toEqual([
			["Test Plan: Promo source", "https://example.com/promo"],
		]);
	});

	it("is left out when the plan ran another model", () => {
		const verdict = { ...fit(promoted), families: [rarer] };
		const { container } = render(<PlanPromotions verdict={verdict} />);
		expect(container.textContent).toBe("");
	});
});
