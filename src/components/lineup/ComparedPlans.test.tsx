// @vitest-environment happy-dom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import type { Plan } from "#/domain/model";
import { COVERED_FAMILIES } from "#/lib/families";
import type { FitSearch } from "#/lib/fit";
import { LinkedComparison } from "../page/LinkedComparisonFixture";
import { testPlan } from "../testPlan";
import {
	amountField,
	answer,
	column,
	columnNames,
	large,
	namedColumn,
	PLANS,
	RARER,
	rarer,
	small,
	title,
	usual,
	verdict,
} from "../week/weekFixtures";

afterEach(cleanup);

/** Compares every one of these plans on a link's week. */
function mount(fit?: FitSearch, plans: readonly Plan[] = PLANS) {
	const compared = plans.map(({ id }) => id);
	render(<LinkedComparison plans={plans} fit={fit} compared={compared} />);
}

/** Among all the models, some were never run with reasoning off. */
const UNPRICED: FitSearch = {
	models: [...COVERED_FAMILIES],
	unit: "tasks",
	effort: "none",
};

describe("the answer to a week", () => {
	it("is there before anyone types: the example's, over the page's own picks", () => {
		render(<LinkedComparison plans={PLANS} />);
		expect(answer()).toBe(
			"Small holds your week for $20 a month. No plan does it for less. It leaves about 50% to spare.",
		);
		expect(amountField().value).toBe("250");
		expect(columnNames()).toEqual([
			"Small",
			"Medium",
			"Large",
			"Pay per token",
		]);
	});

	it("is the cheapest plan that holds it, whose price stands out", () => {
		mount({ amount: 800 });
		expect(title()).toBe("Medium holds your week for $50 a month.");
		expect(namedColumn()).toBe("Medium");
	});

	it("is paying per token when that costs less", () => {
		mount({ amount: 3 });
		expect(answer()).toBe(
			"Paying per token is cheapest, at $13 a month. The cheapest plan that holds your week is Small, for $20 a month.",
		);
		expect(namedColumn()).toBe("Pay per token");
	});

	it("is the plan that comes closest when none holds it", () => {
		mount({ amount: 4000 });
		expect(answer()).toBe(
			"No plan holds this week. Large comes closest, but runs out around Thursday.",
		);
		expect(namedColumn()).toBe("Large");
	});

	it("goes over the budget rather than leave the week without one", () => {
		mount({ amount: 800, budget: 30 });
		expect(answer()).toBe(
			"Medium holds your week for $50 a month. No plan within your $30 budget does. It leaves about 20% to spare.",
		);
	});
});

describe("a week with no price", () => {
	it("says why, and weighs no plan on it", () => {
		mount(UNPRICED);
		expect(answer()).toMatch(/^This week has no price\. \S/);
		expect(columnNames()).toEqual(["Small", "Medium", "Large"]);
		expect(document.querySelector(".column-verdict")).toBeNull();
		expect(document.querySelector("[data-boxed]")).toBeNull();
	});

	it("gives no advice on the plan already paid for", () => {
		mount({ ...UNPRICED, have: small.id });
		expect(answer()).toContain(
			"You pay for Small. Your week has no price, so we can't say whether it fits.",
		);
		expect(answer()).not.toMatch(/Keep it|Switch/);
	});

	it("asks for a model when none is picked", () => {
		mount({ among: [], amount: 800 });
		expect(title()).toBe("Pick a model.");
	});
});

/** What is read out of a changed week, which waits until it has settled. */
function heard(amount: string): string {
	const announced = screen.getByRole("status");
	expect(announced.textContent).toBe("");
	fireEvent.input(amountField(), { target: { value: amount } });
	expect(announced.textContent).toBe("");
	act(() => {
		vi.advanceTimersByTime(1000);
	});
	return announced.textContent;
}

describe("the announced answer", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("follows a changed week once it settles", () => {
		mount();
		expect(heard("800")).toBe(
			"$800 a week. Medium holds your week for $50 a month. No plan does it for less. It leaves about 20% to spare.",
		);
	});

	it("names the plan already paid for before what to do about it", () => {
		mount({ amount: 250, have: large.id });
		expect(heard("300")).toMatch(/ You pay for Large\. Switch\. Small holds /);
	});
});

/** $40 a month and a cap the vendor printed: about $350 a week of the usual
 * model. */
const published = testPlan({
	label: "Published",
	monthlyPriceUsd: 40,
	families: [usual],
	publishedAllowance: {
		url: "https://example.com/allowance",
		basis: "The pricing page",
		apiUsdPerMonthByFamily: { [usual]: 1500 },
	},
});

/** The compared plans whose box has the edge of an estimate. */
function dashed(): string[] {
	return columnNames().filter((name) =>
		column(name).querySelector("[data-estimated]"),
	);
}

describe("the compared plans", () => {
	it("stand cheapest first, each with how its week ends, then paying per token", () => {
		mount({ amount: 800 });
		expect(columnNames().map((name) => [name, verdict(name)])).toEqual([
			["Small", "Runs out around Friday"],
			["Medium", "About 20% to spare"],
			["Large", "About 60% to spare"],
			["Pay per token", "The same week with no plan"],
		]);
	});

	it("have a dashed edge only for an estimated size, which the page explains", () => {
		const meaning = /A dashed edge means the size is an estimate/;
		mount({ amount: 800 }, [...PLANS, published]);
		expect(dashed()).toEqual(["Small", "Medium", "Large"]);
		expect(verdict("Published")).toBe("Runs out on Thursday");
		expect(screen.getByText(meaning)).toBeTruthy();
		cleanup();
		mount({ amount: 800 }, [published]);
		expect(dashed()).toEqual([]);
		expect(screen.queryByText(meaning)).toBeNull();
	});

	it("have no box for a size nobody knows, or a model the plan doesn't run", () => {
		const uncapped = testPlan({ label: "Uncapped", families: [rarer] });
		mount({ among: [rarer], amount: 100 }, [small, large, uncapped]);
		expect(verdict("Small")).toBe(`Doesn't run ${RARER}`);
		expect(verdict("Uncapped")).toBe("Nobody knows how much it holds");
		const boxed = columnNames().filter((name) =>
			column(name).querySelector("[data-boxed]"),
		);
		expect(boxed).toEqual(["Large"]);
	});

	it("say what the star on a price means", () => {
		mount({ amount: 250 }, [
			small,
			{ ...large, confidence: "secondary" as const },
		]);
		expect(column("Large").textContent).toContain("$100*");
		expect(
			screen.getAllByText("* The price comes from secondary sources."),
		).not.toHaveLength(0);
	});
});
