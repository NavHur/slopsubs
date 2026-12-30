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
import { LinkedComparison } from "../page/LinkedComparisonFixture";
import type { ComparedView } from "../page/useComparison";
import { answer, choose, openList, PLANS } from "../week/weekFixtures";

afterEach(cleanup);

function mount(fit: FitSearch) {
	const onWrite = vi.fn<(patch: Partial<ComparedView>) => void>();
	render(<LinkedComparison plans={PLANS} fit={fit} onWrite={onWrite} />);
	openList("plans");
	return onWrite;
}

const BUDGET = "Monthly budget";
const MONTHLY = "Dollars a month";
const ANOTHER = "Another amount";

function budgetField() {
	return screen.queryByRole<HTMLInputElement>("spinbutton", { name: MONTHLY });
}

function budgetSelect() {
	return screen.getByRole<HTMLSelectElement>("combobox", { name: BUDGET });
}

describe("the budget", () => {
	it("sets plans above it aside, and lets go of them again", async () => {
		const onWrite = mount({ amount: 800 });
		choose(BUDGET, "Up to $20 a month");
		expect(answer()).toContain("No plan within your $20 budget does.");
		choose(BUDGET, "Any price");
		expect(answer()).toBe(
			"Medium holds your week for $50 a month. No plan does it for less. It leaves about 20% to spare.",
		);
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

/** Picks an amount on offer and asks for the field once more, which starts
 * afresh. */
function chooseAgain(usd: string) {
	choose(BUDGET, `Up to $${usd} a month`);
	expect(screen.queryByRole("alert")).toBeNull();
	choose(BUDGET, ANOTHER);
	expect(budgetField()?.value).toBe(usd);
	expect(screen.queryByRole("alert")).toBeNull();
}

describe("another budget", () => {
	it("is typed in a field of its own, which goes once it is left blank", async () => {
		const onWrite = mount({ amount: 800 });
		expect(budgetField()).toBeNull();
		choose(BUDGET, ANOTHER);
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
		choose(BUDGET, ANOTHER);
		fireEvent.blur(screen.getByRole("spinbutton", { name: MONTHLY }));
		expect(budgetField()?.value).toBe("");
	});

	it("opens a link's own amount in the field, until another is chosen", async () => {
		mount({ amount: 800, budget: 5 });
		expect(budgetField()?.value).toBe("5");
		expect(document.activeElement).not.toBe(budgetField());
		await userEvent.clear(screen.getByRole("spinbutton", { name: MONTHLY }));
		await userEvent.keyboard("20");
		expect(budgetField()?.value).toBe("20");
		choose(BUDGET, "Up to $30 a month");
		expect(budgetField()).toBeNull();
		expect(budgetSelect().value).toBe("30");
	});

	it("starts from the budget there is, and says what it can't take", async () => {
		mount({ amount: 800, budget: 20 });
		choose(BUDGET, ANOTHER);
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
		choose(BUDGET, ANOTHER);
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
