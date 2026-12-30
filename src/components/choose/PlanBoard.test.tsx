// @vitest-environment happy-dom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { plans as sold } from "#/data";
import type { Plan } from "#/domain/model";
import type { FitSearch } from "#/lib/fit";
import { AUTO } from "#/lib/linkedPicks";
import { markedPrice } from "#/lib/verdictCopy";
import { LinkedComparison } from "../page/LinkedComparisonFixture";
import type { ComparedView } from "../page/useComparison";
import { planId, testPlan } from "../testPlan";
import {
	amountField,
	button,
	columnNames,
	findButton,
	huge,
	isPressed,
	large,
	medium,
	openList,
	PLANS,
	rarer,
	small,
	spoken,
	title,
} from "../week/weekFixtures";

afterEach(cleanup);

/** The page over some plans, which it picks from itself unless told. */
function mount(
	fit: FitSearch,
	{ plans = PLANS, compared }: { plans?: readonly Plan[]; compared?: string[] },
) {
	const onWrite = vi.fn<(patch: Partial<ComparedView>) => void>();
	render(
		<LinkedComparison
			plans={plans}
			fit={fit}
			compared={compared}
			onWrite={onWrite}
		/>,
	);
	openList("plans");
	return onWrite;
}

/** Every button of the list of plans, as it is read out. */
function listed(): string[] {
	const list = screen.getByRole("dialog", { name: "Plans" });
	return [...list.querySelectorAll<HTMLElement>("[aria-pressed]")].map(spoken);
}

describe("the list of plans", () => {
	it("has every plan on the site, with its price", () => {
		mount({ amount: 250 }, { plans: sold });
		const [pick, ...rest] = listed();
		expect(pick).toBe("Pick for me");
		expect(rest.pop()).toBe("Pay per token");
		expect(rest).toHaveLength(sold.length);
		const missing = sold.filter(
			(plan) =>
				!rest.some((name) =>
					name.startsWith(`${plan.label} ${markedPrice(plan)}`),
				),
		);
		expect(missing).toEqual([]);
	});

	it("shows which plans are compared", () => {
		mount({ amount: 250 }, { compared: [large.id] });
		expect(isPressed("Large $100")).toBe(true);
		expect(isPressed("Small $20")).toBe(false);
	});

	it("puts a pressed plan beside the compared ones, and takes it out again", () => {
		const onWrite = mount({ amount: 250 }, { compared: [large.id] });
		fireEvent.click(button("Small $20"));
		expect(columnNames()).toEqual(["Small", "Large", "Pay per token"]);
		expect(onWrite).toHaveBeenLastCalledWith({ plans: [large.id, small.id] });
		fireEvent.click(button("Large $100"));
		expect(columnNames()).toEqual(["Small", "Pay per token"]);
		expect(onWrite).toHaveBeenLastCalledWith({ plans: [small.id] });
	});

	it("puts paying per token beside them, or takes it out", () => {
		const onWrite = mount({ amount: 250 }, { compared: [small.id] });
		fireEvent.click(button("Pay per token"));
		expect(columnNames()).toEqual(["Small"]);
		expect(onWrite).toHaveBeenLastCalledWith({ api: false });
		fireEvent.click(button("Pay per token"));
		expect(columnNames()).toEqual(["Small", "Pay per token"]);
	});
});

const AUTOMATIC = "Press a plan to choose your own.";
const OWN = "These are your own picks.";

/** One more than the page picks: all but Huge for a small week, and all but
 * Small for a big one. */
const plans = [...PLANS, huge];

describe("Pick for me", () => {
	it("follows the week until a plan is pressed", () => {
		mount({ amount: 250 }, { plans });
		expect(columnNames().slice(0, 3)).toEqual(["Small", "Medium", "Large"]);
		fireEvent.input(amountField(), { target: { value: "3000" } });
		expect(columnNames().slice(0, 3)).toEqual(["Medium", "Large", "Huge"]);
		fireEvent.click(button("Medium $50"));
		fireEvent.input(amountField(), { target: { value: "250" } });
		expect(columnNames()).toEqual(["Large", "Huge", "Pay per token"]);
	});

	it("says whose picks they are", () => {
		mount({ amount: 250 }, { plans });
		expect(isPressed("Pick for me")).toBe(true);
		expect(screen.getByText(AUTOMATIC)).toBeTruthy();
		fireEvent.click(button("Huge $200"));
		expect(isPressed("Pick for me")).toBe(false);
		expect(screen.getByText(OWN)).toBeTruthy();
	});

	it("goes back to the page's picks", () => {
		const onWrite = mount({ amount: 250 }, { plans, compared: [huge.id] });
		fireEvent.click(button("Pick for me"));
		expect(columnNames().slice(0, 3)).toEqual(["Small", "Medium", "Large"]);
		expect(onWrite).toHaveBeenLastCalledWith({ plans: AUTO });
	});

	it("keeps what it picked when it is turned off", () => {
		const onWrite = mount({ amount: 250 }, { plans });
		fireEvent.click(button("Pick for me"));
		expect(onWrite).toHaveBeenLastCalledWith({
			plans: [large.id, small.id, medium.id],
		});
		fireEvent.input(amountField(), { target: { value: "3000" } });
		expect(columnNames().slice(0, 3)).toEqual(["Small", "Medium", "Large"]);
	});
});

describe("the plans that can run the week", () => {
	const RUN_IT = "Compare the other 2 plans";

	it("are all compared at one press, with the focus still in the list", async () => {
		const week = { among: [rarer], amount: 100 };
		const onWrite = mount(week, { plans, compared: [small.id] });
		await userEvent.click(button(RUN_IT));
		expect(columnNames()).toEqual(["Large", "Huge", "Pay per token"]);
		expect(onWrite).toHaveBeenLastCalledWith({ plans: [large.id, huge.id] });
		expect(findButton(RUN_IT)).toBeNull();
		const list = screen.getByRole("dialog", { name: "Plans" });
		expect(document.activeElement).toBe(list.querySelector(".toggles .toggle"));
	});

	it("join the paid-for plan, which stays", async () => {
		const week = { among: [rarer], amount: 100, have: small.id };
		const onWrite = mount(week, { plans, compared: [small.id] });
		await userEvent.click(button(RUN_IT));
		const kept = [large.id, huge.id, small.id];
		expect(onWrite).toHaveBeenLastCalledWith({ plans: kept });
		expect(findButton(RUN_IT)).toBeNull();
	});

	it("are offered while every plan can run it too", () => {
		mount({ amount: 250 }, { plans, compared: [small.id] });
		expect(screen.getByText(/^Compare the other/)).toBeTruthy();
	});
});

function clear(): HTMLElement {
	return screen.getByRole("button", { name: "Clear the plans" });
}

describe("Clear", () => {
	it("starts the comparison anew, from the page's picks as from one's own", () => {
		const onWrite = mount({ amount: 250 }, {});
		fireEvent.click(clear());
		expect(onWrite).toHaveBeenLastCalledWith({ plans: [] });
		expect(columnNames()).toEqual(["Pay per token"]);
		expect(title()).toBe("Pick the plans to compare.");
		expect(screen.getByText("Press the plans to compare.")).toBeTruthy();
		fireEvent.click(button("Large $100"));
		expect(columnNames()).toEqual(["Large", "Pay per token"]);
		fireEvent.click(clear());
		expect(columnNames()).toEqual(["Pay per token"]);
	});

	it("keeps the focus once there is nothing left to clear", async () => {
		const onWrite = mount({ amount: 250 }, { compared: [large.id] });
		expect(clear().getAttribute("aria-disabled")).toBe("false");
		await userEvent.click(clear());
		expect(document.activeElement).toBe(clear());
		expect(clear().getAttribute("aria-disabled")).toBe("true");
		await userEvent.keyboard("{Enter}");
		expect(onWrite).toHaveBeenCalledTimes(1);
	});
});

describe("a plan that can't do much for the week", () => {
	it("says why, and can still be compared", async () => {
		const unsized = testPlan({
			id: planId("unsized"),
			label: "Unsized",
			families: [rarer],
		});
		const fit = { among: [rarer], amount: 100, budget: 60 };
		mount(fit, { plans: [small, large, unsized], compared: [] });
		expect(listed()).toEqual([
			"Pick for me",
			"Small $20, can't run your week",
			"Unsized $20, no known size",
			"Large $100, over your budget",
			"Pay per token",
		]);
		expect(
			screen.getByText(
				"Faint: can't run your week, over your budget, or no known size.",
			),
		).toBeTruthy();
		fireEvent.click(button("Unsized $20, no known size"));
		await waitFor(() => expect(columnNames()).toContain("Unsized"));
	});

	it("needs no note while there is none", () => {
		mount({ amount: 250 }, {});
		expect(screen.queryByText(/^Faint/)).toBeNull();
	});
});

it("says under the list what a starred price there means", () => {
	const starred = { ...large, confidence: "secondary" as const };
	mount({ amount: 250 }, { plans: [small, starred], compared: [small.id] });
	expect(listed()).toContain("Large $100*");
	const list = screen.getByRole("dialog", { name: "Plans" });
	expect(
		within(list).getByText("* The price comes from secondary sources."),
	).toBeTruthy();
});
