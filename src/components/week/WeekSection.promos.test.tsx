// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";
import type { FamilyId, Plan } from "#/domain/model";
import type { FitSearch } from "#/lib/fit";
import { TEST_PROMO } from "../promoFixture";
import { LinkedWeek } from "./LinkedWeekFixture";
import {
	answer,
	fable,
	lanes,
	large,
	medium,
	opus,
	sectionUnder,
	small,
	spoken,
} from "./weekFixtures";

afterEach(cleanup);

function promoted(plan: Plan, family: FamilyId = opus): Plan {
	return { ...plan, promotionByFamily: { [family]: TEST_PROMO } };
}

function mount(plans: readonly Plan[], fit: FitSearch) {
	render(<LinkedWeek plans={plans} fit={fit} />);
}

/** The band with the answer, as it is read out. */
function band() {
	const heading = screen.getByRole("heading", { level: 1 });
	const section = heading.closest("section");
	return section ? spoken(section) : "";
}

it("counts a promotion in the answer, and says it ends", () => {
	mount([promoted(small), medium], { amount: 250 });
	expect(answer()).toBe(
		"Small covers it for $20 a month, with about 75% to spare.",
	);
	expect(band()).toContain("Promo until Jan 3, 2027. Double test usage.");
	expect(band()).not.toContain("Medium");
});

it("marks the other plans a promotion stretches, and explains it inside", () => {
	mount([small, promoted(medium), large], { amount: 250 });
	expect(lanes()).toEqual([
		"Medium, $50 a month, 2× promo, about 88% to spare",
		"Large, $100 a month, about 88% to spare",
	]);
	expect(spoken(sectionUnder("The other plans, cheapest first"))).toContain(
		"Promo until Jan 3, 2027. Double test usage.",
	);
});

it("says nothing of a promotion on a model the week doesn't use", () => {
	mount([small, promoted(large, fable)], { amount: 250 });
	expect(document.body.textContent).not.toContain("Promo until");
	expect(lanes()[0]).not.toContain("promo");
});

it("says it of the plan the answer names over the budget", () => {
	mount([promoted(medium)], { amount: 800, budget: 10 });
	expect(answer()).toBe(
		"Medium covers it for $50 a month, with about 60% to spare. No plan within your $10 budget does.",
	);
	expect(band()).toContain("Promo until Jan 3, 2027.");
});
