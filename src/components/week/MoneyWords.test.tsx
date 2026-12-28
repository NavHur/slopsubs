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
import { plans } from "#/data";
import type { FitSearch } from "#/lib/fit";
import { starNote } from "#/lib/verdictCopy";
import { LinkedWeek } from "./LinkedWeekFixture";
import type { WeekPatch } from "./useWeekFit";
import {
	answer,
	answerSection,
	choose,
	large,
	PLANS,
	small,
	spoken,
} from "./weekFixtures";

afterEach(cleanup);

function mount(fit: FitSearch, sold = PLANS) {
	const onWrite = vi.fn<(patch: WeekPatch) => void>();
	render(<LinkedWeek plans={sold} fit={fit} onWrite={onWrite} />);
	return onWrite;
}

const BUDGET = "Monthly budget";
const MONTHLY = "Dollars a month";

function budgetField() {
	return screen.queryByRole<HTMLInputElement>("spinbutton", { name: MONTHLY });
}

function selectNamed(name: string) {
	return screen.getByRole<HTMLSelectElement>("combobox", { name });
}

describe("the budget", () => {
	it("sets plans above it aside, and lets go of them again", async () => {
		const onWrite = mount({ amount: 800 });
		choose(BUDGET, "for up to $20 a month");
		expect(answer()).toContain("No plan within your $20 budget does.");
		choose(BUDGET, "on any budget");
		expect(answer()).toBe("Medium holds your week, with about 20% to spare.");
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
	choose(BUDGET, `for up to $${usd} a month`);
	expect(screen.queryByRole("alert")).toBeNull();
	choose(BUDGET, "for up to another amount");
	expect(budgetField()?.value).toBe(usd);
	expect(screen.queryByRole("alert")).toBeNull();
}

describe("another budget", () => {
	it("types another amount in a field of its own, and lets it go", async () => {
		const onWrite = mount({ amount: 800 });
		expect(budgetField()).toBeNull();
		choose(BUDGET, "for up to another amount");
		expect(document.activeElement).toBe(budgetField());
		await userEvent.keyboard("5");
		expect(answer()).toContain("No plan within your $5 budget does.");
		await leaveBlank();
		expect(budgetField()).toBeNull();
		expect(selectNamed(BUDGET).value).toBe("none");
		await waitFor(() =>
			expect(onWrite).toHaveBeenLastCalledWith({
				fit: { amount: 800, budget: undefined },
			}),
		);
	});

	it("keeps a blank field open when the focus leaves with the window", () => {
		mount({ amount: 800 });
		choose(BUDGET, "for up to another amount");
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
		choose(BUDGET, "for up to $30 a month");
		expect(budgetField()).toBeNull();
		expect(selectNamed(BUDGET).value).toBe("30");
	});

	it("starts from the budget there is, and says what it can't take", async () => {
		mount({ amount: 800, budget: 20 });
		choose(BUDGET, "for up to another amount");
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
		choose(BUDGET, "for up to another amount");
		await userEvent.click(screen.getByRole("spinbutton", { name: MONTHLY }));
		editUnread(true);
		expect(screen.getByRole("alert").textContent).toContain("Enter a budget");
		editUnread(false);
		expect(answer()).not.toContain("budget");
		await userEvent.tab();
		expect(budgetField()).toBeNull();
		expect(selectNamed(BUDGET).value).toBe("none");
	});
});

describe("the plan already paid for", () => {
	const PAID = "The plan you pay for";

	it("is any plan on the site, and goes in the link", async () => {
		const onWrite = mount({ amount: 250 }, plans);
		const options = [...selectNamed(PAID).options]
			.filter(({ disabled }) => !disabled)
			.map(({ value }) => value);
		expect(options.toSorted()).toEqual(
			["", ...plans.map(({ id }) => id)].toSorted(),
		);
		const [{ id }] = plans;
		fireEvent.change(selectNamed(PAID), { target: { value: id } });
		expect(selectNamed(PAID).value).toBe(id);
		await waitFor(() =>
			expect(onWrite).toHaveBeenLastCalledWith({
				fit: { amount: 250, have: id },
			}),
		);
		choose(PAID, "nothing yet");
		await waitFor(() =>
			expect(onWrite).toHaveBeenLastCalledWith({
				fit: { amount: 250, have: undefined },
			}),
		);
	});

	it("says in its list what a starred price there means", () => {
		mount({ amount: 250 });
		const options = [...selectNamed(PAID).options];
		const notes = options.filter(({ disabled }) => disabled);
		const note = starNote(plans);
		expect(notes.map(({ textContent }) => textContent)).toEqual(
			note ? [note] : [],
		);
		expect(notes).toEqual(options.slice(options.length - notes.length));
	});

	it("is kept or not by whether the week fits it for the least money", () => {
		mount({ amount: 250, have: small.id });
		expect(spoken(answerSection())).toContain(
			"Keep it. Nothing cheaper holds your week.",
		);
		cleanup();
		mount({ amount: 250, have: large.id });
		expect(spoken(answerSection())).toContain(
			"Switch. Small holds your week too, for $80 a month less.",
		);
	});
});
