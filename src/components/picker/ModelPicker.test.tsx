// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ComponentProps, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { FamilyId } from "#/domain/model";
import { plan, reported } from "#/domain/recommend-test-fixtures";
import { planValue } from "#/domain/value";
import type { Coverage } from "#/lib/coverage";
import {
	COVERED_FAMILIES,
	familyName,
	FRONTIER_FAMILIES,
	NOTABLE_FAMILIES,
} from "#/lib/families";
import { requireValue } from "#/lib/requireValue";
import type { ReasoningLevel } from "#/lib/view";
import { ModelPicker } from "./ModelPicker";

afterEach(cleanup);

/** A plan with a cap for each of these models. */
function planWith(families: readonly FamilyId[]) {
	const caps = Object.fromEntries(families.map((family) => [family, 100]));
	const included = { families: [...families], reportedCap: reported(caps) };
	return planValue(plan("picked", included), []);
}

/** A benchmark that scores and prices every model, all of them on a plan. */
const EVERYTHING: Coverage = {
	benchmarkName: "Test Bench",
	scored: new Map(COVERED_FAMILIES.map((family) => [family, ["high"]])),
	plans: [planWith(COVERED_FAMILIES)],
	hiddenEfforts: [],
};

type Overrides = Partial<
	Pick<ComponentProps<typeof ModelPicker>, "coverage" | "onReset">
>;

/** The model list, picking models and efforts as the page would. */
function Picking(overrides: Overrides) {
	const [selected, onSelect] = useState<FamilyId[]>([]);
	const [hidden, onHideEfforts] = useState<ReasoningLevel[]>([]);
	return (
		<ModelPicker
			selection={{ selected, onSelect }}
			hiddenEfforts={hidden}
			onHideEfforts={onHideEfforts}
			coverage={EVERYTHING}
			onReset={null}
			{...overrides}
		/>
	);
}

function checkbox(family: FamilyId) {
	const name = familyName(family);
	return screen.getByRole<HTMLInputElement>("checkbox", {
		name: (label) => label === name || label.startsWith(`${name} No`),
	});
}

/** A model's row: its name, and any reason the charts can't draw it. */
function rowText(family: FamilyId) {
	return requireValue(checkbox(family).closest("li"), family).textContent;
}

/** The names of the models picked in the list. */
function pickedNames() {
	return screen
		.queryAllByRole("checkbox", { checked: true })
		.map((box) => box.closest("label")?.textContent);
}

function search() {
	return screen.getByRole<HTMLInputElement>("searchbox", {
		name: "Find a model or lab",
	});
}

describe("the models to pick from", () => {
	it("picks and unpicks one", async () => {
		const [first] = FRONTIER_FAMILIES;
		render(<Picking />);
		await userEvent.click(checkbox(first));
		expect(pickedNames()).toEqual([familyName(first)]);
		await userEvent.click(checkbox(first));
		expect(pickedNames()).toEqual([]);
	});

	it("picks and clears a whole group at once", async () => {
		render(<Picking />);
		const notable = screen.getByRole("region", { name: "Notable" });
		const all = within(notable).getByRole("button", { name: "All" });
		await userEvent.click(all);
		expect(pickedNames()).toEqual(NOTABLE_FAMILIES.map(familyName));
		expect(all.getAttribute("aria-pressed")).toBe("true");
		await userEvent.click(all);
		expect(pickedNames()).toEqual([]);
	});

	it("resets only when something differs from the default, and keeps the focus", async () => {
		const onReset = vi.fn<() => void>();
		const { rerender } = render(<Picking onReset={onReset} />);
		const button = screen.getByRole<HTMLButtonElement>("button", {
			name: "Reset to the default models",
		});
		await userEvent.click(button);
		rerender(<Picking onReset={null} />);
		// A browser takes the focus off a button that turns disabled.
		expect(button.disabled).toBe(false);
		expect(button.getAttribute("aria-disabled")).toBe("true");
		await userEvent.click(button);
		expect(onReset).toHaveBeenCalledOnce();
	});
});

it("says beside a model why the charts can't draw it", () => {
	const [drawn, unscored, unplanned] = FRONTIER_FAMILIES;
	const scored = new Map(EVERYTHING.scored);
	scored.delete(unscored);
	const plans = [planWith(COVERED_FAMILIES.filter((f) => f !== unplanned))];
	render(<Picking coverage={{ ...EVERYTHING, scored, plans }} />);
	expect(rowText(drawn)).toBe(familyName(drawn));
	expect(rowText(unscored)).toBe(`${familyName(unscored)} No Test Bench score`);
	expect(rowText(unplanned)).toBe(
		`${familyName(unplanned)} Not in the picked plans`,
	);
});

describe("searching the models", () => {
	it("lists every match, and says when there is none", async () => {
		const [wanted] = NOTABLE_FAMILIES;
		render(<Picking />);
		await userEvent.type(search(), familyName(wanted));
		const results = within(screen.getByRole("region", { name: "Results" }));
		expect(results.getByText(familyName(wanted))).toBeTruthy();
		expect(results.getAllByRole("checkbox").length).toBeLessThan(
			COVERED_FAMILIES.length,
		);
		await userEvent.clear(search());
		await userEvent.type(search(), "no such model");
		expect(screen.getByText("No model matches.")).toBeTruthy();
	});

	it("clears on Escape before anything around it hears the key", async () => {
		render(<Picking />);
		await userEvent.type(search(), "x");
		const heard = vi.fn<(event: KeyboardEvent) => void>();
		document.addEventListener("keydown", heard);
		await userEvent.keyboard("{Escape}");
		expect(search().value).toBe("");
		expect(heard).not.toHaveBeenCalled();
		await userEvent.keyboard("{Escape}");
		expect(heard).toHaveBeenCalledOnce();
		document.removeEventListener("keydown", heard);
	});
});

it("names every effort in sentence case, x-high in words", () => {
	render(<Picking />);
	const efforts = screen.getByRole("group", { name: "Reasoning effort" });
	expect(
		within(efforts)
			.getAllByRole("button")
			.map((button) => button.textContent),
	).toEqual("None,Minimal,Low,Medium,High,X-high,Max,Persistent".split(","));
});

it("turns a reasoning effort off and on", async () => {
	render(<Picking />);
	const efforts = screen.getByRole("group", { name: "Reasoning effort" });
	const high = within(efforts).getByRole("button", { name: "High" });
	expect(high.getAttribute("aria-pressed")).toBe("true");
	await userEvent.click(high);
	expect(high.getAttribute("aria-pressed")).toBe("false");
	await userEvent.click(high);
	expect(high.getAttribute("aria-pressed")).toBe("true");
});
