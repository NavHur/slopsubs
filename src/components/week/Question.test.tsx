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

const MONTHLY = "Dollars a month";

function budgetField() {
	return screen.queryByRole<HTMLInputElement>("spinbutton", { name: MONTHLY });
}

function budgetSelect() {
	return screen.getByRole<HTMLSelectElement>("combobox", {
		name: "Monthly budget",
	});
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
			"Enter an amount from 0.000001 to 1 billion.",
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
});

async function leaveBlank() {
	await userEvent.keyboard("{Backspace}");
	expect(answer()).not.toContain("budget");
	expect(screen.queryByRole("alert")).toBeNull();
	await userEvent.tab();
}

/** Picks a preset and asks for the field once more, which starts afresh. */
function chooseAgain(usd: string) {
	choose("Monthly budget", `for up to $${usd} a month`);
	expect(screen.queryByRole("alert")).toBeNull();
	choose("Monthly budget", "for up to another amount");
	expect(budgetField()?.value).toBe(usd);
	expect(screen.queryByRole("alert")).toBeNull();
}

describe("another budget", () => {
	it("types another amount in a field of its own, and lets it go", async () => {
		const onWrite = mount({ amount: 800 });
		expect(budgetField()).toBeNull();
		choose("Monthly budget", "for up to another amount");
		expect(document.activeElement).toBe(budgetField());
		await userEvent.keyboard("5");
		expect(answer()).toContain("No plan within your $5 budget does.");
		await leaveBlank();
		expect(budgetField()).toBeNull();
		expect(budgetSelect().value).toBe("none");
		await waitFor(() =>
			expect(onWrite).toHaveBeenLastCalledWith({
				fit: { amount: 800, budget: undefined },
			}),
		);
	});

	it("keeps a blank field open when the focus leaves with the window", () => {
		mount({ amount: 800 });
		choose("Monthly budget", "for up to another amount");
		fireEvent.blur(screen.getByRole("spinbutton", { name: MONTHLY }));
		expect(budgetField()?.value).toBe("");
	});

	it("opens a link's own amount in the field, until another is chosen", async () => {
		mount({ amount: 800, budget: 5 });
		expect(budgetField()?.value).toBe("5");
		expect(document.activeElement).toBe(document.body);
		await userEvent.clear(screen.getByRole("spinbutton", { name: MONTHLY }));
		await userEvent.keyboard("20");
		expect(budgetField()?.value).toBe("20");
		choose("Monthly budget", "for up to $30 a month");
		expect(budgetField()).toBeNull();
		expect(budgetSelect().value).toBe("30");
	});

	it("starts from the budget there is, and says what it can't take", async () => {
		mount({ amount: 800, budget: 20 });
		choose("Monthly budget", "for up to another amount");
		expect(budgetField()?.value).toBe("20");
		await userEvent.clear(screen.getByRole("spinbutton", { name: MONTHLY }));
		await userEvent.keyboard("0");
		expect(screen.getByRole("alert").textContent).toBe(
			"Enter a budget from 0.000001 to 1 billion.",
		);
		chooseAgain("20");
	});
});

/** Puts text with no number in it in the budget's field, or clears it again. A
 * browser reports both as an empty value, and the first as `badInput` too. */
function editUnread(badInput: boolean) {
	const field = screen.getByRole("spinbutton", { name: MONTHLY });
	const validity = { configurable: true, value: { badInput } };
	Object.defineProperty(field, "validity", validity);
	fireEvent.input(field, { target: { value: "" } });
}

describe("a budget that isn't a number", () => {
	it.each([
		["no budget", undefined],
		["a budget", 15],
	])("is an error until it is cleared, starting from %s", async (_, budget) => {
		mount({ amount: 800, budget });
		choose("Monthly budget", "for up to another amount");
		await userEvent.click(screen.getByRole("spinbutton", { name: MONTHLY }));
		editUnread(true);
		expect(screen.getByRole("alert").textContent).toContain("Enter a budget");
		editUnread(false);
		expect(answer()).not.toContain("budget");
		await userEvent.tab();
		expect(budgetField()).toBeNull();
		expect(budgetSelect().value).toBe("none");
	});
});
