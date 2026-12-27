// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { FitSearch } from "#/lib/fit";
import { LinkedWeek } from "./LinkedWeekFixture";
import type { WeekPatch } from "./useWeekFit";
import { amountField, answer, choose, usual, PLANS } from "./weekFixtures";

afterEach(cleanup);

/** The page's week for a link's `fit`, and what it writes back to the URL. */
function mount(fit: FitSearch = { amount: 250 }) {
	const onWrite = vi.fn<(patch: WeekPatch) => void>();
	render(<LinkedWeek plans={PLANS} fit={fit} onWrite={onWrite} />);
	return onWrite;
}

const UNIT = "What the week is measured in";
const EFFORT = "Reasoning effort";

describe("the amount on the box", () => {
	it("changes the answer as it is typed, and the link once, when it rests", async () => {
		const onWrite = mount();
		await userEvent.clear(amountField());
		await userEvent.type(amountField(), "800");
		expect(answer()).toMatch(/^Medium holds your week/);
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

describe("the unit on the box", () => {
	it("measures the week in a benchmark's tasks, and moves the page to it", () => {
		const onWrite = mount({ models: [usual], amount: 250 });
		choose(UNIT, "Omniscience tasks");
		expect(onWrite).toHaveBeenCalledOnce();
		expect(onWrite.mock.lastCall?.[0]).toMatchObject({
			fit: { unit: "tasks" },
			benchmark: "omniscience",
		});
		expect(amountField().getAttribute("aria-label")).toBe("Tasks a week");
	});

	it("brings back the amount that was set, not one rounded on the way", () => {
		mount({ models: [usual], amount: 685 });
		choose(UNIT, "Omniscience tasks");
		choose(UNIT, "Intelligence Index tasks");
		choose(UNIT, "at API prices");
		expect(amountField().value).toBe("685");
	});

	it("asks for an effort only when the week is counted in tasks", () => {
		mount();
		expect(screen.queryByRole("combobox", { name: EFFORT })).toBeNull();
		choose(UNIT, "Intelligence Index tasks");
		choose(EFFORT, "at low effort");
		expect(
			screen.getByRole<HTMLSelectElement>("combobox", { name: EFFORT }).value,
		).toBe("low");
	});
});
