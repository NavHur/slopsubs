// @vitest-environment happy-dom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { FitSearch } from "#/lib/fit";
import { testPlan } from "../testPlan";
import { LinkedWeek } from "./LinkedWeekFixture";
import {
	amountField,
	answer,
	fable,
	lanes,
	large,
	opus,
	PLANS,
	sectionUnder,
	small,
	spoken,
} from "./weekFixtures";

afterEach(cleanup);

/** The page's week for a link's `fit`, and the answer it opens with. */
function answerTo(fit: FitSearch | undefined, plans = PLANS): string {
	render(<LinkedWeek plans={plans} fit={fit} />);
	return answer();
}

describe("the week a page opens on", () => {
	it("is the example, already answered, without a week in the link", () => {
		expect(answerTo(undefined)).toBe(
			"Small covers it for $20 a month, with about 50% to spare.",
		);
		expect(amountField().value).toBe("250");
		expect(
			screen.getByRole("button", { name: "any flagship model" }),
		).toBeTruthy();
	});

	it("is the link's own when it has one", () => {
		expect(answerTo({ models: [fable], amount: 500 })).toBe(
			"Large covers it for $100 a month, with about 50% to spare.",
		);
		expect(amountField().value).toBe("500");
		expect(screen.getByRole("button", { name: "Fable 5.2" })).toBeTruthy();
	});
});

describe("the answer to a week", () => {
	it("is the cheapest plan that covers it", () => {
		expect(answerTo({ amount: 800 })).toBe(
			"Medium covers it for $50 a month, with about 20% to spare.",
		);
	});

	it("is paying per token when that costs less", () => {
		expect(answerTo({ amount: 3 })).toBe(
			"Pay per token costs $13 a month, less than any plan that covers it. The cheapest, Small, is $20.",
		);
	});

	it("is the plan that gets furthest when none covers it", () => {
		expect(answerTo({ amount: 4000 })).toBe(
			"Large gets furthest, for $100 a month, and still runs out around Thursday.",
		);
	});

	it("goes over the budget rather than leave the week without one", () => {
		expect(answerTo({ amount: 800, budget: 30 })).toBe(
			"Medium covers it for $50 a month, with about 20% to spare. No plan within your $30 budget does.",
		);
	});

	it("says why a week has no price, and shows nothing worked out from one", () => {
		expect(answerTo({ models: [opus], unit: "tasks", effort: "none" })).toMatch(
			/^No price for this week, because Intelligence Index has no /,
		);
		expect(screen.queryByRole("slider")).toBeNull();
		expect(lanes()).toEqual([]);
	});
});

describe("the announced answer", () => {
	it("follows a changed week once it settles, with what its cap rests on", () => {
		vi.useFakeTimers();
		render(<LinkedWeek plans={PLANS} />);
		const announced = screen.getByRole("status");
		expect(announced.textContent).toBe("");
		fireEvent.change(amountField(), { target: { value: "800" } });
		expect(announced.textContent).toBe("");
		act(() => {
			vi.advanceTimersByTime(1000);
		});
		expect(announced.textContent).toBe(
			"Medium covers it for $50 a month, with about 20% to spare. Estimated cap.",
		);
		vi.useRealTimers();
	});
});

it("marks where a plan's ink stops as an estimate only for an estimated cap", () => {
	const published = testPlan({
		label: "Published",
		monthlyPriceUsd: 40,
		families: [opus],
		publishedAllowance: {
			url: "https://example.com/allowance",
			basis: "The pricing page",
			apiUsdPerMonthByFamily: { [opus]: 1500 },
		},
	});
	answerTo({ amount: 800 }, [...PLANS, published]);
	const marked = [...document.querySelectorAll("li summary")]
		.filter((lane) => lane.querySelector("[data-estimated]"))
		.map((lane) => spoken(lane).split(",")[0]);
	expect(marked).toEqual(["Small", "Large"]);
	expect(lanes()[1]).toBe("Published, $40 a month, runs out on Thursday");
});

describe("the plans under the answer", () => {
	it("are the others, cheapest first, each with how its week ends", () => {
		answerTo({ amount: 800 });
		expect(lanes()).toEqual([
			"Small, $20 a month, runs out around Friday",
			"Large, $100 a month, about 60% to spare",
		]);
	});

	it("are every sized plan when paying per token is cheaper", () => {
		answerTo({ amount: 3 });
		expect(lanes().map((lane) => lane.split(",")[0])).toEqual([
			"Small",
			"Medium",
			"Large",
		]);
	});

	it("keep the way to the charts when the answer is the only one", () => {
		answerTo({ amount: 250 }, [small]);
		expect(spoken(sectionUnder("No other plan to compare"))).toContain(
			"Chart the plan that covers the week",
		);
		expect(lanes()).toEqual([]);
	});

	it("say what the star on a price means", () => {
		const starred = { ...large, confidence: "secondary" as const };
		answerTo({ amount: 250 }, [small, starred]);
		expect(lanes()).toEqual(["Large, $100* a month, about 88% to spare"]);
		expect(
			screen.getByText("* The price comes from secondary sources."),
		).toBeTruthy();
	});
});

describe("the plans left out", () => {
	it("are listed with the reason for each", () => {
		const uncapped = testPlan({ label: "Uncapped", families: [fable] });
		// Large is over the budget too, but the answer names it.
		const dearer = testPlan({
			label: "Dearer",
			monthlyPriceUsd: 500,
			families: [fable],
		});
		answerTo({ models: [fable], amount: 100, budget: 60 }, [
			...PLANS,
			uncapped,
			dearer,
		]);
		const reasons = [...sectionUnder("Left out").querySelectorAll("li")];
		expect(reasons.map(spoken)).toEqual([
			"Without Fable 5.2: Test (2 plans).",
			"With no known cap yet: Uncapped.",
			"Over your budget: Dearer.",
		]);
	});

	it("have no heading when there are none", () => {
		answerTo({ amount: 250 });
		expect(screen.queryByRole("heading", { name: "Left out" })).toBeNull();
	});
});
