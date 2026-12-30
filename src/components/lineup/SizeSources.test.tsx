// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import type { FamilyId, Plan } from "#/domain/model";
import type { FitSearch } from "#/lib/fit";
import { requireValue } from "#/lib/requireValue";
import { LinkedComparison } from "../page/LinkedComparisonFixture";
import { TEST_PROMO } from "../promoFixture";
import { testPlan } from "../testPlan";
import {
	answer,
	column,
	large,
	medium,
	RARER,
	rarer,
	small,
	spoken,
	USUAL,
	usual,
} from "../week/weekFixtures";

afterEach(cleanup);

function mount(plans: readonly Plan[], fit: FitSearch) {
	const compared = plans.map(({ id }) => id);
	render(<LinkedComparison plans={plans} fit={fit} compared={compared} />);
}

/** What the list of sources has on a compared plan. */
function sourcesOf(name: string): HTMLElement {
	const heading = screen.getByRole("heading", { level: 3, name });
	return requireValue(heading.closest("li"), `the sources of ${name}`);
}

function linkNames(name: string): string[] {
	return within(sourcesOf(name)).getAllByRole("link").map(spoken);
}

describe("what the compared plans' sizes rest on", () => {
	it("is how each cap is known, how much that is for the price, and where to read it", () => {
		mount([small], { amount: 250 });
		const said = spoken(sourcesOf("Small"));
		expect(said).toContain("Estimated cap. Reported multiple.");
		expect(said).toMatch(/gives about \d+× its price/);
		expect(linkNames("Small")).toEqual([
			"Small: Pricing source",
			"Small: Cap source",
		]);
	});

	it("is the vendor's own words for a size that nobody knows", () => {
		const uncapped = testPlan({
			label: "Uncapped",
			families: [usual],
			limits: "5x higher usage limits",
		});
		mount([small, uncapped], { amount: 250 });
		const said = spoken(sourcesOf("Uncapped"));
		expect(said).toContain("Nobody has published or measured how much");
		expect(said).toContain("5x higher usage limits");
		expect(said).toContain(`Runs ${USUAL}.`);
		expect(linkNames("Uncapped")).toEqual(["Uncapped: Pricing source"]);
	});

	it("names the models of a plan that runs none of the week's", () => {
		mount([small, large], { among: [rarer], amount: 100 });
		expect(spoken(sourcesOf("Small"))).toContain(`Runs ${USUAL}`);
		expect(spoken(sourcesOf("Large"))).toContain("Estimated cap.");
	});

	it("are sourced for a plan that the week can't be weighed on", () => {
		mount([promoted(small), large], { among: [rarer], amount: 100 });
		expect(spoken(sourcesOf("Small"))).toContain("Estimated cap.");
		expect(linkNames("Small")).toEqual([
			"Small: Pricing source",
			"Small: Cap source",
			"Small: Promo source",
		]);
	});

	it("says which plans sell a fixed amount rather than a rate window", () => {
		const fixed = /sells a fixed amount of usage/;
		mount([small, { ...medium, allowanceKind: "credit" }], { amount: 250 });
		expect(spoken(sourcesOf("Medium"))).toMatch(fixed);
		expect(spoken(sourcesOf("Small"))).not.toMatch(fixed);
	});
});

it("says where a plan starts to pay off with no plan compared", () => {
	render(
		<LinkedComparison
			plans={[small, large]}
			fit={{ amount: 1 }}
			compared={[]}
		/>,
	);
	expect(spoken(sourcesOf("Pay per token"))).toMatch(/pay off above/);
});

function promoted(plan: Plan, family: FamilyId = usual): Plan {
	return { ...plan, promotionByFamily: { [family]: TEST_PROMO } };
}

describe("a promotion that makes a box larger", () => {
	it("counts in the answer, and is named in the plan's column and sources", () => {
		mount([promoted(small), medium], { amount: 250 });
		expect(answer()).toContain("It leaves about 75% to spare.");
		expect(spoken(column("Small"))).toContain("2× the usual size until Jan 3");
		expect(spoken(column("Medium"))).not.toContain("the usual size");
		expect(spoken(sourcesOf("Small"))).toContain(
			"Promo until Jan 3, 2027. Double test usage.",
		);
	});

	it("on a model that the week doesn't use is named under the multiple", () => {
		mount([small, promoted(large, rarer)], { amount: 250 });
		expect(RARER).not.toBe(USUAL);
		expect(spoken(column("Large"))).not.toMatch(/until Jan 3/);
		expect(spoken(sourcesOf("Large"))).toContain("Promo until Jan 3");
	});
});
