// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";
import type { FamilyId, Plan } from "#/domain/model";
import type { FitSearch } from "#/lib/fit";
import { TEST_PROMO } from "../promoFixture";
import { LinkedWeek } from "./LinkedWeekFixture";
import {
	answer,
	answerSection,
	rarer,
	large,
	medium,
	usual,
	shelfButton,
	shelved,
	small,
	spoken,
} from "./weekFixtures";

afterEach(cleanup);

function promoted(plan: Plan, family: FamilyId = usual): Plan {
	return { ...plan, promotionByFamily: { [family]: TEST_PROMO } };
}

function mount(plans: readonly Plan[], fit: FitSearch) {
	render(<LinkedWeek plans={plans} fit={fit} />);
}

it("counts a promotion in the answer, and says it ends", () => {
	mount([promoted(small), medium], { amount: 250 });
	expect(answer()).toBe("Small holds your week, with about 75% to spare.");
	expect(spoken(answerSection())).toContain(
		"Promo until Jan 3, 2027. Double test usage.",
	);
});

it("marks the boxes that a promotion makes larger, and explains it inside", () => {
	mount([small, promoted(medium), large], { amount: 250 });
	expect(shelved()).toEqual([
		"$20 a month, Small, About 50% to spare, The cheapest box that holds it",
		"$50 a month, Medium, About 88% to spare, Promo until Jan 3",
		"$100 a month, Large, About 88% to spare",
	]);
	expect(document.body.textContent).not.toContain("Double test usage");
	fireEvent.click(shelfButton("Medium"));
	expect(screen.getByText("Promo until Jan 3, 2027.")).toBeTruthy();
	expect(document.body.textContent).toContain("Double test usage");
});

it("says nothing of a promotion on a model the week doesn't use", () => {
	mount([small, promoted(large, rarer)], { amount: 250 });
	expect(document.body.textContent).not.toContain("Promo until");
});

it("says it of the plan the answer names over the budget", () => {
	mount([promoted(medium)], { amount: 800, budget: 10 });
	expect(answer()).toBe(
		"Medium holds your week, with about 60% to spare. No plan within your $10 budget does.",
	);
	expect(spoken(answerSection())).toContain("Promo until Jan 3, 2027.");
});
