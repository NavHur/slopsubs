// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { leaderboards } from "#/data";
import { hasCost } from "#/domain/cost";
import type { FitSearch } from "#/lib/fit";
import { LinkedComparison } from "../page/LinkedComparisonFixture";
import type { ComparedView } from "../page/useComparison";
import {
	amountField,
	choose,
	column,
	PLANS,
	spoken,
	title,
	usual,
} from "../week/weekFixtures";

afterEach(cleanup);

function mount(fit?: FitSearch) {
	const onWrite = vi.fn<(patch: Partial<ComparedView>) => void>();
	render(<LinkedComparison plans={PLANS} fit={fit} onWrite={onWrite} />);
	return onWrite;
}

async function typeAmount(amount: string) {
	await userEvent.clear(amountField());
	await userEvent.type(amountField(), amount);
}

describe("the week's amount", () => {
	it("is called an example until the visitor changes it", async () => {
		mount();
		expect(
			screen.getByText("This is an example week. How big is yours?"),
		).toBeTruthy();
		await typeAmount("800");
		expect(screen.getByText("How big is your week?")).toBeTruthy();
		expect(screen.queryByText(/example week/)).toBeNull();
	});

	it("changes what the page says, and the link once it rests", async () => {
		const onWrite = mount({ amount: 250 });
		await typeAmount("800");
		expect(title()).toBe("Medium holds your week for $50 a month.");
		await waitFor(() =>
			expect(onWrite).toHaveBeenLastCalledWith({ fit: { amount: 800 } }),
		);
	});

	it("says which amounts it takes, and keeps the last week it could read", async () => {
		mount({ amount: 800 });
		await typeAmount("0");
		expect(amountField().getAttribute("aria-invalid")).toBe("true");
		expect(screen.getByRole("alert").textContent).toBe(
			"Enter an amount from 0.000001 to 1 billion.",
		);
		expect(title()).toBe("Medium holds your week for $50 a month.");
	});
});

const UNIT = "What the week is measured in";
const EFFORT = "Reasoning effort";

/** A data refresh may leave the usual model without a cost for its tasks at an
 * effort these cases choose. */
const isCosted = ["high", "low"].every((effort) =>
	leaderboards.intelligence.models.some(
		(run) => run.family === usual && run.effort === effort && hasCost(run),
	),
);

describe.skipIf(!isCosted)("what the week is measured in", () => {
	it("counts the same week in a benchmark's tasks, and back again", () => {
		mount({ among: [usual], amount: 800 });
		expect(screen.queryByRole("combobox", { name: EFFORT })).toBeNull();
		choose(UNIT, "Intelligence Index tasks");
		expect(amountField().getAttribute("aria-label")).toBe("Tasks a week");
		expect(amountField().value).not.toBe("800");
		expect(title()).toBe("Medium holds your week for $50 a month.");
		choose(UNIT, "at API prices");
		expect(amountField().getAttribute("aria-label")).toBe("Dollars a week");
		expect(amountField().value).toBe("800");
	});

	it("prices the tasks at the chosen effort", async () => {
		const onWrite = mount({ among: [usual], unit: "tasks", amount: 40 });
		const before = spoken(column("Pay per token"));
		choose(EFFORT, "at low effort");
		expect(spoken(column("Pay per token"))).not.toBe(before);
		await waitFor(() =>
			expect(onWrite.mock.lastCall?.[0].fit?.effort).toBe("low"),
		);
	});
});
