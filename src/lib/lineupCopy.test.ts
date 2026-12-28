import { describe, expect, it } from "vite-plus/test";
import {
	big,
	fable,
	max,
	opus,
	plan,
	pro,
	reported,
	small,
	sonnet,
} from "#/domain/recommend-test-fixtures";
import { familyName } from "./families";
import { said } from "./headlineFixtures";

describe("the headline when a compared plan holds the week", () => {
	it("is the cheapest one, that nothing beats it, and what it leaves", () => {
		expect(said({ amount: 200 })).toMatchObject({
			title: "pro holds your week for $20 a month.",
			note: "No plan does it for less. It leaves about 33% to spare.",
			named: pro.id,
			better: null,
		});
	});

	it("is the cheapest of these when another holds it for less", () => {
		const plans = [pro, big, max];
		expect(
			said({ amount: 200 }, { plans, compared: [big, max] }),
		).toMatchObject({
			title: "Of these, big holds your week for the least, $40 a month.",
			note: "pro holds it for $20 a month.",
			named: big.id,
			better: pro,
		});
		expect(said({ amount: 200 }, { plans, compared: [max] })).toMatchObject({
			title: "max holds your week for $100 a month.",
			better: pro,
		});
	});

	it("is no worse than a larger one at the same price", () => {
		const twin = plan("twin", {
			monthlyPriceUsd: 100,
			reportedCap: reported({ [opus]: 1000 }),
		});
		const plans = [pro, twin, max];
		expect(
			said({ amount: 500 }, { plans, compared: [pro, twin] }),
		).toMatchObject({
			title: "twin holds your week for $100 a month.",
			note: "No plan does it for less. It leaves about 50% to spare.",
			better: null,
		});
	});
});

describe("the money in the headline", () => {
	it("keeps the cents and the star of a plan's price", () => {
		const nearly = plan("nearly", {
			monthlyPriceUsd: 199.99,
			confidence: "secondary",
			reportedCap: reported({ [opus]: 900 }),
		});
		expect(said({ amount: 500 }, { plans: [nearly] }).title).toBe(
			"nearly holds your week for $199.99* a month.",
		);
	});

	it.each([50, 1, 99.5])("says that no plan within $%s does", (budget) => {
		expect(said({ amount: 500, budget }).note).toBe(
			`No plan within your $${budget === 99.5 ? "99.50" : budget} budget does. It leaves about 67% to spare.`,
		);
	});
});

describe("the headline when no compared plan holds the week", () => {
	it("names the plan that does, to add it", () => {
		expect(said({ amount: 1000 }, { compared: [pro] })).toMatchObject({
			title: "pro runs out around Wednesday.",
			note: "max holds it for $100 a month.",
			named: null,
			better: max,
		});
		const plans = [small, pro, max];
		expect(
			said({ amount: 1000 }, { plans, compared: [small, pro] }).title,
		).toBe("None of these holds your week.");
	});

	it("says when that plan is over the budget", () => {
		expect(said({ amount: 1000, budget: 20 }, { compared: [pro] }).note).toBe(
			"max holds it for $100 a month, over your $20 budget.",
		);
	});

	it("says that a lone plan doesn't run the week's models", () => {
		expect(said({ among: [fable] }, { compared: [pro] }).title).toBe(
			"pro can't run your week.",
		);
	});
});

describe("the headline when no plan at all holds the week", () => {
	it("names the one that comes closest, and how far it gets", () => {
		// Max's $1,500 a week and $23 of credit are 30% of $5,000.
		expect(said({ amount: 5000 })).toMatchObject({
			title: "No plan holds this week.",
			note: "max comes closest, but runs out around Wednesday.",
			named: max.id,
			better: null,
		});
	});

	it("offers that one when it isn't compared", () => {
		expect(said({ amount: 5000 }, { compared: [pro] })).toMatchObject({
			named: null,
			better: max,
		});
	});

	it("names the one that does on the budget", () => {
		expect(said({ amount: 5000, budget: 20 }).note).toBe(
			"pro comes closest on your $20 budget, but runs out around Monday.",
		);
	});
});

describe("the headline when no plan can be weighed", () => {
	it("says none runs the week's models", () => {
		expect(said({ among: [fable] }, { plans: [pro] }).title).toBe(
			`No plan we can size runs ${familyName(fable)}.`,
		);
		const huge = { among: [fable, opus], amount: 50_000 };
		const lacking = plan("lacking", { families: [sonnet] });
		expect(said({ ...huge, budget: 20 }, { plans: [lacking] }).title).toBe(
			"No plan within your $20 budget runs any of your models.",
		);
	});

	it("says none runs all of the models that share the week", () => {
		expect(
			said({ among: undefined, models: [opus, fable] }, { plans: [pro] }).title,
		).toBe("No plan we can size runs all of your models.");
	});

	it("says none runs them at the effort when that is what is missing", () => {
		const capped = { ...pro, maxEffortByFamily: { [opus]: "medium" as const } };
		const week = { unit: "tasks", amount: 10 } as const;
		expect(said(week, { plans: [capped] }).title).toBe(
			`No plan we can size runs ${familyName(opus)} at high effort.`,
		);
	});
});

describe("the headline when paying per token is cheaper", () => {
	it("says so, beside the cheapest plan that holds the week", () => {
		expect(said({ amount: 1 })).toMatchObject({
			title: "Paying per token is cheapest, at $4.33 a month.",
			note: "The cheapest plan that holds your week is pro, for $20 a month.",
			named: "api",
			better: null,
		});
	});

	it("says when even that is over the budget", () => {
		expect(said({ amount: 1, budget: 4 }).note).toBe(
			"That is over your $4 budget. The cheapest plan that holds your week is pro, for $20 a month.",
		);
		expect(said({ amount: 0.9, budget: 4 }).note).toBe(
			"The cheapest plan that holds your week is pro, for $20 a month.",
		);
	});

	it("is about the plans when the visitor compares only those", () => {
		expect(said({ amount: 1 }, { showsApi: false })).toMatchObject({
			title: "pro holds your week for $20 a month.",
			note: "Paying per token would cost less, $4.33 a month. It leaves just about all of it to spare.",
			named: pro.id,
		});
	});
});

describe("the headline with nothing to compare", () => {
	const compared = [] as const;

	it("asks for plans, and says which one it would take", () => {
		expect(said({ amount: 200 }, { compared })).toMatchObject({
			title: "Pick the plans to compare.",
			note: "pro holds your week for $20 a month.",
			named: null,
			better: pro,
		});
		expect(said({ amount: 5000 }, { compared })).toMatchObject({
			note: "max comes closest to holding your week.",
			better: max,
		});
	});

	it("says that no plan runs the week, when none does", () => {
		const week = { among: [fable] };
		expect(said(week, { plans: [pro], compared })).toMatchObject({
			note: `No plan we can size runs ${familyName(fable)}.`,
			better: null,
		});
	});

	it("asks for a model first when none is picked", () => {
		expect(said({ among: [] })).toMatchObject({
			title: "Pick a model.",
			note: "The plans are weighed on the models you pick.",
			named: null,
		});
	});
});
