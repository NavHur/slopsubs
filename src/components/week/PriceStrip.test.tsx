// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import type { FitSearch } from "#/lib/fit";
import { LinkedWeek } from "./LinkedWeekFixture";
import { amountField, answer, opus, PLANS } from "./weekFixtures";

afterEach(cleanup);

function mount(fit: FitSearch) {
	render(<LinkedWeek plans={PLANS} fit={fit} />);
}

function handle() {
	return screen.getByRole<HTMLInputElement>("slider", {
		name: "How much work is in the week",
	});
}

function dragTo(place: number) {
	fireEvent.change(handle(), { target: { value: String(place) } });
}

describe("the strip's handle", () => {
	it("says the amount in the question's unit", () => {
		mount({ amount: 250 });
		expect(handle().getAttribute("aria-valuetext")).toBe("$250 a week");
		cleanup();
		mount({ models: [opus], unit: "tasks", amount: 40 });
		expect(handle().getAttribute("aria-valuetext")).toBe(
			"40 Intelligence Index tasks a week",
		);
	});

	it.each([
		["ArrowRight", "270"],
		["ArrowUp", "270"],
		["ArrowLeft", "230"],
		["ArrowDown", "230"],
	])("moves by round amounts with %s", (key, amount) => {
		mount({ amount: 250 });
		fireEvent.keyDown(handle(), { key });
		expect(amountField().value).toBe(amount);
	});

	it("moves the question and the answer with it", () => {
		mount({ amount: 250 });
		dragTo(0);
		expect(amountField().value).toBe("1");
		expect(answer()).toContain("Pay per token costs");
	});
});

describe("a week over the budget", () => {
	it("leaves its run hollow, with no lime", () => {
		mount({ amount: 800, budget: 30 });
		expect(document.querySelector(".strip-run[data-over]")).not.toBeNull();
		expect(document.querySelector(".strip-run[data-current]")).toBeNull();
	});

	it("names the plan the handle stands in, over its price", () => {
		mount({ amount: 800, budget: 30 });
		const stacked = document.querySelector("[aria-hidden] .flex-col");
		expect(stacked?.textContent).toBe("Medium$50/mo");
	});
});

describe("the strip's scale", () => {
	it("holds still under a drag, then settles around the new week", () => {
		mount({ amount: 50_000 });
		fireEvent.pointerDown(handle());
		dragTo(50);
		expect(Number(handle().value)).toBeCloseTo(50, 0);
		const amount = amountField().value;
		fireEvent.pointerUp(handle());
		expect(Number(handle().value)).toBeGreaterThan(60);
		expect(amountField().value).toBe(amount);
	});
});

function offPhone(tick: string) {
	return screen.getByText(tick).classList.contains("max-sm:hidden");
}

describe("a week so small that its first tick is long", () => {
	it("leaves the ticks beside it off a phone", () => {
		mount({ any: true, amount: 0.000001 });
		expect(offPhone("$0.0001")).toBe(true);
		expect(offPhone("$1")).toBe(false);
	});
});
