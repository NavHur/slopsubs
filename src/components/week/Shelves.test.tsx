// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import type { FitSearch } from "#/lib/fit";
import { LinkedWeek } from "./LinkedWeekFixture";
import {
	amountField,
	large,
	medium,
	PLANS,
	shelfButton,
	shelved,
	small,
} from "./weekFixtures";

afterEach(cleanup);

function mount(fit: FitSearch, plans = PLANS) {
	render(<LinkedWeek plans={plans} fit={fit} />);
}

function openBoxes(): string[] {
	return PLANS.map(({ label }) => label).filter(
		(label) => shelfButton(label).getAttribute("aria-expanded") === "true",
	);
}

/** The price on a week's label as it shows, and the part of it that is raised. */
function priceLabel(amount: number) {
	mount({ amount });
	const price = document.querySelector(".price");
	return [price?.textContent, price?.querySelector("small")?.textContent];
}

describe("the boxes on the shelves", () => {
	it("are every plan's, cheapest first, each with how its week ends", () => {
		mount({ amount: 800 });
		expect(shelved()).toEqual([
			"$20 a month, Small, Runs out around Friday",
			"$50 a month, Medium, About 20% to spare, The cheapest box that holds it",
			"$100 a month, Large, About 60% to spare",
		]);
	});

	it("have none marked when paying per token is the answer", () => {
		mount({ amount: 3 });
		expect(shelved()).toHaveLength(3);
		expect(shelved().join()).not.toContain("holds it");
	});

	it("mark the one that comes closest when none holds the week", () => {
		mount({ amount: 4000 });
		expect(shelved()[2]).toBe(
			"$100 a month, Large, Runs out around Thursday, Comes closest to holding it",
		);
	});

	it("leave out the ones over the budget, except the answer", () => {
		mount({ amount: 800, budget: 30 });
		expect(shelved().map((words) => words.split(", ")[1])).toEqual([
			"Small",
			"Medium",
		]);
	});
});

describe("the plan paid for", () => {
	it("keeps its box and its mark when it is over the budget", () => {
		mount({ amount: 800, budget: 30, have: large.id });
		expect(shelved()[2]).toContain("Large, ");
		expect(shelved()[2]).toContain("You pay for this");
	});
});

describe("the price on the label", () => {
	it("raises the cents", () => {
		expect(priceLabel(1)).toEqual(["$433", "33"]);
	});

	it("keeps the point of an amount that ends on more than cents", () => {
		expect(priceLabel(0.02)).toEqual(["$0.087", undefined]);
	});
});

describe("a pressed box", () => {
	it("shows what its size rests on, one at a time", () => {
		mount({ amount: 800 });
		expect(openBoxes()).toEqual([]);
		fireEvent.click(shelfButton("Small"));
		expect(openBoxes()).toEqual(["Small"]);
		expect(screen.getByText(/^Holds about 63% of the week\./)).toBeTruthy();
		fireEvent.click(shelfButton("Large"));
		expect(openBoxes()).toEqual(["Large"]);
		expect(screen.queryByText(/^Holds about 63% of the week\./)).toBeNull();
	});

	it("closes when it is pressed again", () => {
		mount({ amount: 800 });
		fireEvent.click(shelfButton("Small"));
		fireEvent.click(shelfButton("Small"));
		expect(openBoxes()).toEqual([]);
	});

	it("stays open while the week changes", () => {
		mount({ amount: 800 });
		fireEvent.click(shelfButton("Small"));
		fireEvent.input(amountField(), { target: { value: "1000" } });
		expect(openBoxes()).toEqual(["Small"]);
		expect(screen.getByText(/^Holds about 50% of the week\./)).toBeTruthy();
	});
});

describe("the plan already paid for", () => {
	it("is marked on its shelf", () => {
		mount({ amount: 800, have: large.id });
		expect(shelved().filter((words) => words.includes("You pay"))).toEqual([
			"$100 a month, Large, About 60% to spare, You pay for this",
		]);
	});

	it("can be the answer too", () => {
		mount({ amount: 800, have: medium.id }, [small, medium]);
		expect(shelved()[1]).toBe(
			"$50 a month, Medium, About 20% to spare, The cheapest box that holds it, You pay for this",
		);
	});
});
