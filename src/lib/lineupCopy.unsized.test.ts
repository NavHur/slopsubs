// What the headline may claim while nobody knows some plan's size.

import { describe, expect, it } from "vite-plus/test";
import {
	fable,
	opus,
	plan,
	pro,
	reported,
} from "#/domain/recommend-test-fixtures";
import { familyName } from "./families";
import { said } from "./headlineFixtures";

const unsized = plan("unsized", { monthlyPriceUsd: 8 });
const plans = [unsized, pro];

describe("a plan with no known size", () => {
	it("keeps the headline from saying that no plan holds the week for less", () => {
		expect(said({ amount: 200 }, { plans }).note).toContain(
			"No plan we can size does it for less.",
		);
		const dearer = { ...unsized, monthlyPriceUsd: 80 };
		expect(said({ amount: 200 }, { plans: [dearer, pro] }).note).toContain(
			"No plan does it for less.",
		);
	});

	it("keeps it from saying that none on the budget does", () => {
		expect(said({ amount: 200, budget: 10 }, { plans }).note).toContain(
			"No plan we can size within your $10 budget does.",
		);
	});

	it("keeps it from saying that no plan holds the week, or runs it", () => {
		expect(said({ amount: 10_000 }, { plans }).title).toBe(
			"No plan we can size holds this week.",
		);
		expect(
			said({ amount: 10_000, budget: 8 }, { plans: [unsized] }).title,
		).toBe(
			`No plan we can size within your $8 budget runs ${familyName(opus)}.`,
		);
	});

	it("narrows which plan is the cheapest beside paying per token", () => {
		expect(said({ amount: 1 }, { plans }).note).toBe(
			"The cheapest plan we can size that holds your week is pro, for $20 a month.",
		);
	});
});

describe("comparing a plan with no known size", () => {
	it("doesn't say that it holds the week, or that it doesn't", () => {
		expect(said({ amount: 200 }, { plans, compared: [unsized] }).title).toBe(
			"Nobody knows if unsized holds your week.",
		);
		expect(said({ amount: 1000 }, { plans: [...plans] }).title).toBe(
			"No plan we can size holds this week.",
		);
	});

	it("speaks of the others when none of those holds it", () => {
		const large = plan("large", {
			monthlyPriceUsd: 300,
			reportedCap: reported({ [opus]: 5000 }),
		});
		const all = [...plans, large];
		expect(said({ amount: 1000 }, { plans: all, compared: plans }).title).toBe(
			"None of these that we can size holds your week.",
		);
		const lacking = plan("lacking", { families: [fable] });
		expect(
			said(
				{ amount: 1000 },
				{ plans: [...all, lacking], compared: [lacking, pro] },
			).title,
		).toBe("None of these holds your week.");
	});
});
