// @vitest-environment happy-dom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { requireValue } from "#/lib/requireValue";
import { LinkedComparison } from "../page/LinkedComparisonFixture";
import {
	button,
	columnNames,
	PLANS,
	RARER,
	small,
	spoken,
	usual,
} from "../week/weekFixtures";

/** Whether the window is wide enough for the lists beside the page. */
let width = Object.assign(new EventTarget(), { matches: false });

beforeEach(() => {
	width = Object.assign(new EventTarget(), { matches: false });
	vi.stubGlobal("matchMedia", () => width);
	render(
		<LinkedComparison
			plans={PLANS}
			compared={[small.id]}
			fit={{ among: [usual], amount: 250 }}
		/>,
	);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

/** Presses a button of the list that is open over the page. */
async function pressIn(list: HTMLElement, name: string) {
	const found = within(list)
		.getAllByRole("button")
		.find((each) => spoken(each) === name);
	await userEvent.click(requireValue(found, `the button ${name}`));
}

it("opens the plans over the page, where a press compares one", async () => {
	const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
	await userEvent.click(button("Choose plans 1 picked"));
	const list = screen.getByRole("dialog", { name: "Plans" });
	expect(showModal).toHaveBeenCalledOnce();
	await pressIn(list, "Large $100");
	expect(columnNames()).toEqual(["Small", "Large", "Pay per token"]);
	await pressIn(list, "Done");
	expect(screen.queryByRole("dialog")).toBeNull();
	expect(button("Choose plans 2 picked")).toBeTruthy();
});

it("opens the models in the same way", async () => {
	await userEvent.click(button("Choose models 1 picked"));
	const list = screen.getByRole("dialog", { name: "Models" });
	await pressIn(list, RARER);
	await waitFor(() => expect(button("Choose models 2 picked")).toBeTruthy());
});

it("keeps Escape from the chart behind it, which would let go of its pins", async () => {
	await userEvent.click(button("Choose plans 1 picked"));
	const heard = vi.fn<(event: KeyboardEvent) => void>();
	window.addEventListener("keydown", heard);
	fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
	window.removeEventListener("keydown", heard);
	expect(heard).not.toHaveBeenCalled();
});

it("closes the list when the window grows wide enough to have it beside the page", async () => {
	await userEvent.click(button("Choose plans 1 picked"));
	act(() => {
		width.dispatchEvent(new Event("change"));
	});
	expect(screen.queryByRole("dialog")).toBeNull();
});

it("opens beside a wide page, which stays in reach, and closes on Escape", async () => {
	Object.assign(width, { matches: true });
	const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
	await userEvent.click(button("Add a plan"));
	expect(showModal).not.toHaveBeenCalled();
	await userEvent.click(button("Remove Pay per token"));
	expect(columnNames()).toEqual(["Small"]);
	fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
	expect(screen.queryByRole("dialog")).toBeNull();
});

it("gives the focus to the title of either page once its button is gone", async () => {
	await userEvent.click(button("Choose plans 1 picked"));
	const heading = screen.getByRole("heading", { level: 1 });
	// The page with every plan has its own title, not the answer.
	heading.removeAttribute("id");
	button("Done").focus();
	act(() => {
		width.dispatchEvent(new Event("change"));
	});
	expect(document.activeElement).toBe(heading);
});
