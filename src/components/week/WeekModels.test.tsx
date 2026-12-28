// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { familyName, NOTABLE_FAMILIES } from "#/lib/families";
import type { FitSearch } from "#/lib/fit";
import { LinkedWeek } from "./LinkedWeekFixture";
import type { WeekPatch } from "./useWeekFit";
import { fable, opus, PLANS } from "./weekFixtures";

afterEach(cleanup);

/** A model behind "More models". */
const [notable, otherNotable] = NOTABLE_FAMILIES;

function press(name: string) {
	return screen.getByRole("button", { name });
}

function pressed(name: string) {
	return press(name).getAttribute("aria-pressed");
}

/** The question for a link's `fit` with its list of models open. */
async function openModels(fit: FitSearch, word: string) {
	const onWrite = vi.fn<(patch: WeekPatch) => void>();
	render(<LinkedWeek plans={PLANS} fit={fit} onWrite={onWrite} />);
	const button = press(word);
	expect(button.getAttribute("aria-expanded")).toBe("false");
	await userEvent.click(button);
	expect(button.getAttribute("aria-expanded")).toBe("true");
	return onWrite;
}

/** The last week written to the URL, once the last change has rested. */
async function written(onWrite: Awaited<ReturnType<typeof openModels>>) {
	await waitFor(() => expect(onWrite).toHaveBeenCalledOnce());
	return onWrite.mock.lastCall?.[0].fit;
}

describe("the week's models", () => {
	it("are picked in place of any flagship, and named in the question", async () => {
		const onWrite = await openModels({ any: true }, "any flagship model");
		expect(pressed("Any flagship")).toBe("true");
		await userEvent.click(press("Fable 5.2"));
		await userEvent.click(press("Opus 5.6"));
		expect(pressed("Any flagship")).toBe("false");
		expect(press("Fable 5.2 and Opus 5.6")).toBeTruthy();
		await waitFor(() =>
			expect(onWrite).toHaveBeenLastCalledWith({
				fit: { any: false, models: [fable, opus], weights: undefined },
			}),
		);
	});

	it("never drop to none", async () => {
		await openModels({ models: [opus] }, "Opus 5.6");
		const [, option] = screen.getAllByRole("button", { name: "Opus 5.6" });
		await userEvent.click(option);
		expect(option.getAttribute("aria-pressed")).toBe("true");
	});
});

describe("the models behind More models", () => {
	it("stay in sight once picked, with the longer list closed again", async () => {
		await openModels({ models: [opus] }, "Opus 5.6");
		const name = familyName(notable);
		expect(screen.queryByRole("button", { name })).toBeNull();
		await userEvent.click(press("More models"));
		await userEvent.click(press(name));
		await userEvent.click(press("Fewer models"));
		expect(pressed(name)).toBe("true");
		expect(
			screen.queryByRole("button", { name: familyName(otherNotable) }),
		).toBeNull();
	});

	it("hand focus to More models when one is unpicked while they are closed", async () => {
		const name = familyName(notable);
		await openModels({ models: [opus, notable] }, `Opus 5.6 and ${name}`);
		press(name).focus();
		await userEvent.keyboard(" ");
		expect(screen.queryByRole("button", { name })).toBeNull();
		expect(document.activeElement).toBe(press("More models"));
	});

	it("give way to any flagship", async () => {
		const name = familyName(notable);
		await openModels({ models: [notable, opus] }, `${name} and Opus 5.6`);
		await userEvent.click(press("Any flagship"));
		expect(screen.queryByRole("button", { name })).toBeNull();
		expect(press("any flagship model")).toBeTruthy();
	});
});

function shareField(model: string) {
	return screen.getByRole<HTMLInputElement>("spinbutton", {
		name: new RegExp(`^${model}`),
	});
}

async function typeShare(share: string) {
	const field = shareField("Fable 5.2");
	await userEvent.clear(field);
	if (share) await userEvent.type(field, share);
	return field;
}

describe("a model's share of the week", () => {
	const both = { models: [opus, fable] };
	const word = "Opus 5.6 and Fable 5.2";

	it("starts equal, and is offered only when there is more than one", async () => {
		await openModels(both, word);
		expect(shareField("Opus 5.6").placeholder).toBe("50");
		expect(shareField("Opus 5.6").value).toBe("");
		cleanup();
		await openModels({ models: [opus] }, "Opus 5.6");
		expect(screen.queryByText("Share of your week")).toBeNull();
	});

	it("takes a tiny one as typed, and says how it is counted", async () => {
		const onWrite = await openModels(both, word);
		const field = await typeShare("0.04");
		expect(field.value).toBe("0.04");
		expect(field.getAttribute("aria-invalid")).toBeNull();
		expect(
			screen.getByText("Counted as Opus 5.6 >99%, Fable 5.2 <1%."),
		).toBeTruthy();
		expect((await written(onWrite))?.weights).toEqual({ [fable]: 0.04 });
	});

	it("keeps a typed 0 in sight, with the error", async () => {
		const onWrite = await openModels(both, word);
		const field = await typeShare("0");
		expect(field.value).toBe("0");
		expect(field.getAttribute("aria-invalid")).toBe("true");
		expect(screen.getByRole("alert").textContent).toBe(
			"Enter a share from 0.000001 to 1 billion percent.",
		);
		expect(onWrite).not.toHaveBeenCalled();
	});

	it("goes back to an equal part when it is cleared", async () => {
		const weights = { [opus]: 50, [fable]: 150 };
		const onWrite = await openModels({ ...both, weights }, word);
		expect(
			screen.getByText("Counted as Opus 5.6 25%, Fable 5.2 75%."),
		).toBeTruthy();
		await typeShare("");
		expect(screen.queryByText(/^Counted as/)).toBeNull();
		expect((await written(onWrite))?.weights).toEqual({ [opus]: 50 });
	});
});
