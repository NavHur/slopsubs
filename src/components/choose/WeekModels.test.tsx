// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";
import { COVERED_FAMILIES } from "#/lib/families";
import type { FitSearch } from "#/lib/fit";
import { LinkedComparison } from "../page/LinkedComparisonFixture";
import {
	button,
	findButton,
	PLANS,
	RARER,
	rarer,
	title,
	USUAL,
	usual,
} from "../week/weekFixtures";

afterEach(cleanup);

function mount(fit: FitSearch) {
	render(<LinkedComparison plans={PLANS} fit={fit} />);
}

it("drops a model at a press, and leaves the focus on the way to the others", () => {
	mount({ among: [usual, rarer], amount: 800 });
	expect(screen.getByText("on any one of")).toBeTruthy();
	fireEvent.click(button(`Drop ${USUAL}`));
	expect(findButton(`Drop ${USUAL}`)).toBeNull();
	expect(title()).toBe("Large holds your week for $100 a month.");
	expect(document.activeElement).toBe(button("Choose models"));
	fireEvent.click(button(`Drop ${RARER}`));
	expect(screen.getByText("on no model yet")).toBeTruthy();
});

it("says what part of a shared week each model has", () => {
	mount({ models: [usual, rarer], weights: { [usual]: 30, [rarer]: 90 } });
	expect(screen.getByText("shared by")).toBeTruthy();
	expect(button(`Drop ${USUAL} 25%`)).toBeTruthy();
	expect(button(`Drop ${RARER} 75%`)).toBeTruthy();
});

it("counts the models that it has no room for", () => {
	mount({ among: [...COVERED_FAMILIES] });
	expect(screen.getAllByRole("button", { name: /^Drop / })).toHaveLength(10);
	expect(
		screen.getByText(`and ${COVERED_FAMILIES.length - 10} more`),
	).toBeTruthy();
});
