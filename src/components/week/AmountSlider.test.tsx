// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import type { FitSearch } from "#/lib/fit";
import { LinkedComparison } from "../page/LinkedComparisonFixture";
import { amountField, PLANS, title, usual } from "./weekFixtures";

afterEach(cleanup);

function mount(fit: FitSearch) {
	render(<LinkedComparison plans={PLANS} fit={fit} />);
}

function slider() {
	return screen.getByRole<HTMLInputElement>("slider", {
		name: "How much work is in the week",
	});
}

function dragTo(place: number) {
	fireEvent.change(slider(), { target: { value: String(place) } });
}

describe("the week's slider", () => {
	it("says the amount in the week's own unit", () => {
		mount({ amount: 250 });
		expect(slider().getAttribute("aria-valuetext")).toBe("$250 a week");
		cleanup();
		mount({ models: [usual], unit: "tasks", amount: 40 });
		expect(slider().getAttribute("aria-valuetext")).toBe(
			"40 Intelligence Index tasks a week",
		);
	});

	it.each([
		["ArrowRight", "270"],
		["ArrowUp", "270"],
		["ArrowLeft", "230"],
		["ArrowDown", "230"],
		["PageUp", "570"],
		["PageDown", "110"],
	])("moves by round amounts with %s", (key, amount) => {
		mount({ amount: 250 });
		fireEvent.keyDown(slider(), { key });
		expect(amountField().value).toBe(amount);
	});

	it("moves the amount and the answer with it", () => {
		mount({ amount: 250 });
		dragTo(0);
		expect(amountField().value).toBe("1");
		expect(title()).toContain("Paying per token is cheapest");
	});

	it("still moves the amount while no model is picked", () => {
		mount({ among: [], amount: 250 });
		expect(title()).toBe("Pick a model.");
		fireEvent.keyDown(slider(), { key: "ArrowRight" });
		expect(amountField().value).toBe("270");
	});

	it("holds its scale under a drag, then settles around the new week", () => {
		mount({ amount: 50_000 });
		fireEvent.pointerDown(slider(), { pointerType: "mouse" });
		dragTo(50);
		expect(Number(slider().value)).toBeCloseTo(50, 0);
		const amount = amountField().value;
		fireEvent.pointerUp(slider());
		expect(Number(slider().value)).toBeGreaterThan(60);
		expect(amountField().value).toBe(amount);
	});
});

/** A finger comes down on the slider's left part, where a browser moves the
 * thumb at once. */
function touchDown() {
	const finger = { pointerType: "touch", clientX: 80, clientY: 400 };
	fireEvent.pointerDown(slider(), finger);
	dragTo(20);
}

describe("a finger on the week's slider", () => {
	it("leaves the week alone when it scrolls the page from there", () => {
		mount({ amount: 250 });
		touchDown();
		fireEvent.pointerMove(slider(), { clientX: 84, clientY: 380 });
		dragTo(21);
		expect(amountField().value).toBe("250");
		fireEvent.pointerCancel(slider());
		expect(amountField().value).toBe("250");
	});

	it("sets the week where it lifts again", () => {
		mount({ amount: 250 });
		touchDown();
		fireEvent.pointerUp(slider());
		expect(Number(amountField().value)).toBeLessThan(50);
	});

	it("sets the week as it moves along", () => {
		mount({ amount: 250 });
		touchDown();
		fireEvent.pointerMove(slider(), { clientX: 100, clientY: 405 });
		dragTo(25);
		expect(Number(amountField().value)).toBeLessThan(50);
	});
});
