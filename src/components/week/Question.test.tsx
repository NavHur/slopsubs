// @vitest-environment happy-dom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { FitSearch } from "#/lib/fit";
import { LinkedWeek } from "./LinkedWeekFixture";
import type { WeekPatch } from "./useWeekFit";
import { amountField, answer, opus, PLANS } from "./weekFixtures";

afterEach(cleanup);

/** The page's week for a link's `fit`, and what it writes back to the URL. */
function mount(fit: FitSearch = { amount: 250 }) {
	const onWrite = vi.fn<(patch: WeekPatch) => void>();
	render(<LinkedWeek plans={PLANS} fit={fit} onWrite={onWrite} />);
	return onWrite;
}

function choose(name: string, option: string) {
	const select = screen.getByRole("combobox", { name });
	const { value } = screen.getByRole<HTMLOptionElement>("option", {
		name: option,
	});
	fireEvent.change(select, { target: { value } });
}

describe("the amount in the question", () => {
	it("changes the answer as it is typed, and the link once, when it rests", async () => {
		const onWrite = mount();
		await userEvent.clear(amountField());
		await userEvent.type(amountField(), "800");
		expect(answer()).toMatch(/^Medium covers it for \$50/);
		expect(onWrite).not.toHaveBeenCalled();
		await waitFor(() => expect(onWrite).toHaveBeenCalledOnce());
		expect(onWrite).toHaveBeenCalledWith({ fit: { amount: 800 } });
		expect(amountField().value).toBe("800");
	});

	it("keeps a typed 0 in sight, with the error", async () => {
		mount();
		await userEvent.clear(amountField());
		await userEvent.type(amountField(), "0");
		expect(amountField().value).toBe("0");
		expect(amountField().getAttribute("aria-invalid")).toBe("true");
		const alert = screen.getByRole("alert");
		expect(alert.textContent).toBe(
			"Enter an amount above 0 and up to 1 billion.",
		);
		expect(amountField().getAttribute("aria-describedby")).toBe(alert.id);
	});

	it("keeps the last answer while the field has no amount in it", async () => {
		const onWrite = mount();
		const before = answer();
		await userEvent.clear(amountField());
		expect(screen.getByRole("alert")).toBeTruthy();
		expect(answer()).toBe(before);
		expect(onWrite).not.toHaveBeenCalled();
	});
});

describe("the unit in the question", () => {
	it("measures the week in a benchmark's tasks, and moves the page to it", () => {
		const onWrite = mount({ models: [opus], amount: 250 });
		choose("What the week is measured in", "Omniscience tasks");
		expect(onWrite).toHaveBeenCalledOnce();
		expect(onWrite.mock.lastCall?.[0]).toMatchObject({
			fit: { unit: "tasks" },
			benchmark: "omniscience",
		});
		expect(amountField().getAttribute("aria-label")).toBe("Tasks a week");
	});

	it("brings back the amount that was set, not one rounded on the way", () => {
		mount({ models: [opus], amount: 685 });
		choose("What the week is measured in", "Omniscience tasks");
		choose("What the week is measured in", "Intelligence Index tasks");
		choose("What the week is measured in", "at API prices");
		expect(amountField().value).toBe("685");
	});

	it("asks for an effort only when the week is counted in tasks", () => {
		mount();
		expect(
			screen.queryByRole("combobox", { name: "Reasoning effort" }),
		).toBeNull();
		choose("What the week is measured in", "Intelligence Index tasks");
		choose("Reasoning effort", "at low effort");
		expect(
			screen.getByRole<HTMLSelectElement>("combobox", {
				name: "Reasoning effort",
			}).value,
		).toBe("low");
	});
});

describe("the budget in the question", () => {
	it("sets plans above it aside, and lets go of them again", async () => {
		const onWrite = mount({ amount: 800 });
		choose("Monthly budget", "for up to $20 a month");
		expect(answer()).toContain("No plan within your $20 budget does.");
		choose("Monthly budget", "on any budget");
		expect(answer()).toMatch(/^Medium covers it for \$50 a month, with/);
		await waitFor(() =>
			expect(onWrite).toHaveBeenLastCalledWith({
				fit: { amount: 800, budget: undefined },
			}),
		);
	});

	it("offers a link's own budget among the rest, in order", () => {
		mount({ amount: 250, budget: 75 });
		const budgets = [
			...screen.getByRole("combobox", { name: "Monthly budget" }).children,
		].map((option) => option.textContent);
		const own = budgets.indexOf("for up to $75 a month");
		expect(budgets.slice(own - 1, own + 2)).toEqual([
			"for up to $50 a month",
			"for up to $75 a month",
			"for up to $100 a month",
		]);
	});
});
