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
import { leaderboards } from "#/data";
import {
	COVERED_FAMILIES,
	familyName,
	FRONTIER_FAMILIES,
	goesBy,
} from "#/lib/families";
import { ANY_FAMILIES, type FitSearch, MORE_FIT_FAMILIES } from "#/lib/fit";
import { requireValue } from "#/lib/requireValue";
import { LinkedComparison } from "../page/LinkedComparisonFixture";
import type { ComparedView } from "../page/useComparison";
import {
	button,
	findButton,
	isPressed,
	openList,
	PLANS,
	RARER,
	rarer,
	spoken,
	title,
	USUAL,
	usual,
} from "../week/weekFixtures";

afterEach(cleanup);

function mount(fit: FitSearch) {
	const onWrite = vi.fn<(patch: Partial<ComparedView>) => void>();
	render(<LinkedComparison plans={PLANS} fit={fit} onWrite={onWrite} />);
	openList("models");
	return onWrite;
}

/** The last week written to the link, once the last change has rested. */
async function written(onWrite: ReturnType<typeof mount>) {
	await waitFor(() => expect(onWrite).toHaveBeenCalled());
	return onWrite.mock.lastCall?.[0].fit;
}

/** The models behind the list's buttons that match. */
function modelNames(selector: string): string[] {
	const list = screen.getByRole("dialog", { name: "Models" });
	return [...list.querySelectorAll(selector)]
		.map(spoken)
		.filter((name) => name !== ANY_ONE && name !== ALL);
}

function listedModels() {
	return modelNames("[aria-pressed]");
}

function pickedModels() {
	return modelNames('[aria-pressed="true"]');
}

const ANY_ONE = "Any one will do";
const ALL = "I use them all";
const FLAGSHIPS = "Back to the flagships";
const MORE = `${MORE_FIT_FAMILIES.length} more models`;
const FEWER = "Fewer models";

describe("the list of models", () => {
	it("has every model on the site, the older ones behind a button", async () => {
		mount({ any: true });
		expect(listedModels()).toHaveLength(
			COVERED_FAMILIES.length - MORE_FIT_FAMILIES.length,
		);
		await userEvent.click(button(MORE));
		expect(listedModels().toSorted()).toEqual(
			COVERED_FAMILIES.map(familyName).toSorted(),
		);
	});

	it("weighs the plans on the models pressed in it", async () => {
		const onWrite = mount({ among: [usual], amount: 800 });
		expect(pickedModels()).toEqual([USUAL]);
		expect(title()).toBe("Medium holds your week for $50 a month.");
		await userEvent.click(button(RARER));
		await userEvent.click(button(USUAL));
		expect(pickedModels()).toEqual([RARER]);
		expect(title()).toBe("Large holds your week for $100 a month.");
		await waitFor(() =>
			expect(onWrite.mock.lastCall?.[0].fit).toEqual({
				among: [rarer],
				amount: 800,
			}),
		);
	});
});

describe("dropping models", () => {
	it("asks for one once the last is gone", async () => {
		const onWrite = mount({ among: [usual] });
		expect(screen.getByText("It runs all of your week.")).toBeTruthy();
		await userEvent.click(button(USUAL));
		expect(title()).toBe("Pick a model.");
		expect(screen.getByText("Pick at least one.")).toBeTruthy();
		expect((await written(onWrite))?.among).toEqual([]);
		await userEvent.click(button(USUAL));
		expect(title()).toBe("Small holds your week for $20 a month.");
	});

	it("clears them all at once, to start with another", async () => {
		mount({ any: true });
		const clear = screen.getByRole("button", { name: "Clear the models" });
		await userEvent.click(clear);
		expect(pickedModels()).toEqual([]);
		expect(title()).toBe("Pick a model.");
		await userEvent.click(button(RARER));
		expect(pickedModels()).toEqual([RARER]);
	});

	it("goes back to the flagships, with the focus on the first model", async () => {
		const onWrite = mount({ any: true });
		expect(findButton(FLAGSHIPS)).toBeNull();
		await userEvent.click(button(RARER));
		expect(pickedModels()).toHaveLength(ANY_FAMILIES.length + 1);
		await userEvent.click(button(FLAGSHIPS));
		expect(pickedModels()).toEqual(ANY_FAMILIES.map(familyName));
		expect(findButton(FLAGSHIPS)).toBeNull();
		const first = familyName(FRONTIER_FAMILIES[0]);
		expect(document.activeElement).toBe(button(first));
		await waitFor(() =>
			expect(onWrite.mock.lastCall?.[0].fit).toEqual({ any: true }),
		);
	});
});

/** A model of the longer list. */
const [notable, otherNotable] = MORE_FIT_FAMILIES;

describe("the longer list of models", () => {
	it("leaves its picked ones in sight when it closes", async () => {
		mount({ among: [usual] });
		const name = familyName(notable);
		expect(findButton(name)).toBeNull();
		await userEvent.click(button(MORE));
		expect(button(FEWER).getAttribute("aria-expanded")).toBe("true");
		await userEvent.click(button(name));
		await userEvent.click(button(FEWER));
		expect(isPressed(name)).toBe(true);
		expect(findButton(familyName(otherNotable))).toBeNull();
	});

	it("takes the focus when one of them is dropped while it is closed", async () => {
		mount({ among: [usual, notable] });
		const name = familyName(notable);
		button(name).focus();
		await userEvent.keyboard(" ");
		expect(findButton(name)).toBeNull();
		expect(document.activeElement).toBe(button(MORE));
	});
});

/** The longer list, once these words are typed into its field. */
async function find(words: string) {
	await userEvent.click(button(MORE));
	const field = screen.getByRole("searchbox", { name: "Find a model" });
	fireEvent.input(field, { target: { value: words } });
	return within(screen.getByRole("group", { name: "More models" }));
}

describe("the field that finds a model", () => {
	it("leaves the ones that go by the typed words, to pick from", async () => {
		mount({ among: [usual] });
		const name = familyName(otherNotable);
		const list = await find(name.toLowerCase());
		const found = list.getAllByRole("button").map(spoken);
		expect(found).toContain(name);
		expect(found.length).toBeLessThan(MORE_FIT_FAMILIES.length);
		await userEvent.click(button(name));
		expect(pickedModels()).toContain(name);
	});

	it("names the newest ones that it means, which stand above it", async () => {
		mount({ among: [usual] });
		const list = await find(RARER);
		expect(list.queryByRole("button", { name: RARER })).toBeNull();
		const [note] = list.getAllByText(/ listed above\.$/);
		expect(spoken(note)).toContain(RARER);
	});

	// A refresh can leave no lab with that many on the frontier.
	const crowded = Object.values(leaderboards)
		.flatMap((board) => board.models)
		.map((run) => run.labName)
		.find((lab) => FRONTIER_FAMILIES.filter((f) => goesBy(f, lab)).length > 3);

	it.skipIf(!crowded)("names all of them, however many", async () => {
		const lab = requireValue(crowded, "a lab with four models");
		mount({ among: [usual] });
		const list = await find(lab);
		const [note] = list.getAllByText(/ listed above\.$/);
		for (const family of FRONTIER_FAMILIES.filter((f) => goesBy(f, lab)))
			expect(spoken(note)).toContain(familyName(family));
	});

	it("says when there is none", async () => {
		mount({ among: [usual] });
		const list = await find("no such model");
		expect(list.queryAllByRole("button")).toEqual([]);
		const none = "No model goes by that name.";
		expect(list.getAllByText(none)).toHaveLength(1);
		await waitFor(() => expect(list.getAllByText(none)).toHaveLength(2));
	});
});

function shareField(model: string) {
	return screen.getByRole<HTMLInputElement>("spinbutton", {
		name: (name) => name.startsWith(model),
	});
}

async function typeShare(share: string) {
	const field = shareField(RARER);
	await userEvent.clear(field);
	if (share) await userEvent.type(field, share);
	return field;
}

describe("a week that the models share", () => {
	it("is offered with more than one, and starts with equal parts", async () => {
		const onWrite = mount({ among: [usual] });
		expect(findButton(ALL)).toBeNull();
		await userEvent.click(button(RARER));
		expect([isPressed(ANY_ONE), isPressed(ALL)]).toEqual([true, false]);
		await userEvent.click(button(ALL));
		expect([isPressed(ANY_ONE), isPressed(ALL)]).toEqual([false, true]);
		expect(shareField(USUAL).placeholder).toBe("50");
		expect(shareField(USUAL).value).toBe("");
		await waitFor(() =>
			expect(onWrite.mock.lastCall?.[0].fit?.models?.toSorted()).toEqual(
				[usual, rarer].toSorted(),
			),
		);
	});

	it("ends when any one will do, or when one model is left", async () => {
		mount({ models: [usual, rarer] });
		await userEvent.click(button(ANY_ONE));
		expect(isPressed(ALL)).toBe(false);
		expect(screen.queryByText("Share of your week")).toBeNull();
		await userEvent.click(button(ALL));
		await userEvent.click(button(RARER));
		expect(screen.queryByText("Share of your week")).toBeNull();
		expect(pickedModels()).toEqual([USUAL]);
	});

	it("keeps its parts when its own button is pressed again", async () => {
		const weights = { [usual]: 30, [rarer]: 70 };
		mount({ models: [usual, rarer], weights });
		await userEvent.click(button(ALL));
		expect(isPressed(ALL)).toBe(true);
		expect([shareField(USUAL).value, shareField(RARER).value]).toEqual([
			"30",
			"70",
		]);
	});
});

describe("a model's share of the week", () => {
	const both = { models: [usual, rarer] };

	it("takes a tiny one as typed, and says how it is counted", async () => {
		const onWrite = mount(both);
		const field = await typeShare("0.04");
		expect(field.value).toBe("0.04");
		expect(field.getAttribute("aria-invalid")).toBeNull();
		expect(
			screen.getByText(`Counted as ${USUAL} >99%, ${RARER} <1%.`),
		).toBeTruthy();
		expect((await written(onWrite))?.weights).toEqual({ [rarer]: 0.04 });
	});

	it("keeps a typed 0 in sight, with the error", async () => {
		const onWrite = mount(both);
		const field = await typeShare("0");
		expect(field.value).toBe("0");
		expect(field.getAttribute("aria-invalid")).toBe("true");
		expect(screen.getByRole("alert").textContent).toBe(
			"Enter a share from 0.000001 to 1 billion percent.",
		);
		expect(onWrite).not.toHaveBeenCalled();
	});

	it("goes back to an equal part when it is cleared", async () => {
		const weights = { [usual]: 50, [rarer]: 150 };
		const onWrite = mount({ ...both, weights });
		expect(
			screen.getByText(`Counted as ${USUAL} 25%, ${RARER} 75%.`),
		).toBeTruthy();
		await typeShare("");
		expect(screen.queryByText(/^Counted as/)).toBeNull();
		expect((await written(onWrite))?.weights).toEqual({ [usual]: 50 });
	});
});
