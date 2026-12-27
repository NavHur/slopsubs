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
import { familyId, testPlan } from "../testPlan";
import { LinkedWeek } from "./LinkedWeekFixture";
import {
	amountField,
	answer,
	answerSection,
	boxTitle,
	rarer,
	large,
	usual,
	PLANS,
	RARER,
	shelved,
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
			"Small holds your week, with about 50% to spare.",
		);
		expect(amountField().value).toBe("250");
		expect(
			screen.getByRole("button", { name: "any flagship model" }),
		).toBeTruthy();
	});

	it("says that it is an example until its work changes", () => {
		render(<LinkedWeek plans={PLANS} />);
		const example = /^This is an example week/;
		expect(screen.getByText(example)).toBeTruthy();
		fireEvent.change(screen.getByRole("combobox", { name: "Monthly budget" }), {
			target: { value: "100" },
		});
		expect(screen.getByText(example)).toBeTruthy();
		fireEvent.input(amountField(), { target: { value: "800" } });
		expect(screen.queryByText(example)).toBeNull();
		expect(screen.getByText("How big is your week?")).toBeTruthy();
	});

	it("is the link's own when it has one", () => {
		expect(answerTo({ models: [rarer], amount: 500 })).toBe(
			"Large holds your week, with about 50% to spare.",
		);
		expect(amountField().value).toBe("500");
		expect(screen.getByRole("button", { name: RARER })).toBeTruthy();
	});
});

describe("the answer to a week", () => {
	it("is the cheapest plan that holds it", () => {
		expect(answerTo({ amount: 800 })).toBe(
			"Medium holds your week, with about 20% to spare.",
		);
		expect(boxTitle()).toBe("Medium holds your week");
	});

	it("is paying per token when that costs less", () => {
		expect(answerTo({ amount: 3 })).toBe(
			"Paying per token costs less than any plan that holds your week. The cheapest, Small, is $20.",
		);
		expect(boxTitle()).toBe("Pay per token");
	});

	it("is the plan that comes closest when none holds it", () => {
		expect(answerTo({ amount: 4000 })).toBe(
			"Large comes closest to holding your week, but runs out around Thursday.",
		);
		expect(boxTitle()).toBe("Large comes closest to holding your week");
	});

	it("goes over the budget rather than leave the week without one", () => {
		expect(answerTo({ amount: 800, budget: 30 })).toBe(
			"Medium holds your week, with about 20% to spare. No plan within your $30 budget does.",
		);
	});

	it("says why a week has no price, and shows nothing worked out from one", () => {
		expect(answerTo({ models: [familyId("unlisted")], unit: "tasks" })).toMatch(
			/^This week has no price, because Intelligence Index has no cost for unlisted\./,
		);
		expect(boxTitle()).toBe("No price");
		expect(screen.queryByRole("slider")).toBeNull();
		expect(shelved()).toEqual([]);
	});

	it("says why it can't weigh the plan paid for against an unpriced week", () => {
		answerTo({
			models: [familyId("unlisted")],
			unit: "tasks",
			have: small.id,
		});
		expect(spoken(answerSection())).toContain(
			"Your week has no price, so we can't say whether it fits.",
		);
		expect(spoken(answerSection())).not.toMatch(/Keep it|Switch/);
	});
});

describe("the announced answer", () => {
	it("follows a changed week once it settles, with what its cap rests on", () => {
		vi.useFakeTimers();
		render(<LinkedWeek plans={PLANS} />);
		const announced = screen.getByRole("status");
		expect(announced.textContent).toBe("");
		fireEvent.input(amountField(), { target: { value: "800" } });
		expect(announced.textContent).toBe("");
		act(() => {
			vi.advanceTimersByTime(1000);
		});
		expect(announced.textContent).toBe(
			"$800 a week. Medium holds your week, with about 20% to spare. $50 a month. Estimated cap.",
		);
		vi.useRealTimers();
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

describe("a box's edges", () => {
	it("are dashed on a shelf only for an estimated cap", () => {
		answerTo({ amount: 800 }, [...PLANS, published]);
		const dashed = [...document.querySelectorAll("li")]
			.filter((item) => item.querySelector("[data-estimated]"))
			.map((item) => spoken(item).split(", ")[1]);
		expect(dashed).toEqual(["Small", "Medium", "Large"]);
		expect(shelved()[1]).toBe("$40 a month, Published, Runs out on Thursday");
	});

	it.each([
		["dashed for an estimated cap", small, true],
		["solid for a published one", published, false],
	])("are %s around the answer", (_, plan, dashed) => {
		answerTo({ amount: 250 }, [plan]);
		const box = screen.getByRole("heading", { level: 1 }).parentElement;
		expect(box?.hasAttribute("data-estimated")).toBe(dashed);
	});
});

/** The lines on the plans that have no box, and why. */
function reasons(): string[] {
	const heading = screen.getByRole("heading", { name: "Not on these shelves" });
	const lines = heading.parentElement?.querySelectorAll("p") ?? [];
	return [...lines].map(spoken);
}

describe("the plans left out", () => {
	it("are listed with the reason for each", () => {
		const uncapped = testPlan({ label: "Uncapped", families: [rarer] });
		// Large is over the budget too, but the answer names it.
		const dearer = testPlan({
			label: "Dearer",
			monthlyPriceUsd: 500,
			families: [rarer],
		});
		answerTo({ models: [rarer], amount: 100, budget: 60 }, [
			...PLANS,
			uncapped,
			dearer,
		]);
		expect(reasons()).toEqual([
			`Without ${RARER}: Test (2 plans).`,
			"With no known cap yet: Uncapped.",
			"Over your budget: Dearer.",
		]);
	});

	it("have no heading when there are none", () => {
		answerTo({ amount: 250 });
		expect(
			screen.queryByRole("heading", { name: "Not on these shelves" }),
		).toBeNull();
	});

	it("are all that is said of a week that no plan's box is drawn for", () => {
		answerTo({ models: [rarer], amount: 100 }, [small]);
		expect(boxTitle()).toBe("No plan");
		expect(
			screen.getByRole("heading", { name: "No box to put on a shelf" }),
		).toBeTruthy();
		expect(reasons()).toEqual([`Without ${RARER}: Small.`]);
	});

	it("say what the star on a price means", () => {
		const starred = { ...large, confidence: "secondary" as const };
		answerTo({ amount: 250 }, [small, starred]);
		expect(shelved()[1]).toContain("$100* a month");
		// The list of plans to pay for ends on a note of its own.
		expect(
			screen.getByText("* The price comes from secondary sources.", {
				ignore: "option",
			}),
		).toBeTruthy();
	});
});
