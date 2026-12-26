// @vitest-environment happy-dom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { PickerDialog } from "./PickerDialog";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

/** A page whose button opens the lists over or beside it. */
function Page() {
	const [open, setOpen] = useState(false);
	return (
		<>
			<button type="button" onClick={() => setOpen(true)}>
				3 plans
			</button>
			{open && (
				<PickerDialog
					tab="plans"
					tabs={
						<button type="button" role="tab" aria-selected>
							Plans
						</button>
					}
					onClose={() => setOpen(false)}
				>
					The plans
				</PickerDialog>
			)}
		</>
	);
}

/** Answers whether the window is wide enough for the lists beside a chart, with
 * the query a test can change. */
function stubWidth(wide: boolean) {
	const query = Object.assign(new EventTarget(), { matches: wide });
	vi.stubGlobal("matchMedia", () => query);
	return query;
}

async function openLists() {
	await userEvent.click(screen.getByRole("button", { name: "3 plans" }));
	return screen.getByRole<HTMLDialogElement>("dialog", {
		name: "Plans and models",
	});
}

it.each([
	["beside the chart on a wide screen", true],
	["over the page on a phone", false],
] as const)("opens %s", async (_, wide) => {
	const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
	stubWidth(wide);
	render(<Page />);
	const lists = await openLists();
	expect(lists.open).toBe(true);
	expect(showModal).toHaveBeenCalledTimes(wide ? 0 : 1);
});

it("starts on its open tab, and closes on Done", async () => {
	stubWidth(true);
	render(<Page />);
	await openLists();
	expect(document.activeElement).toBe(screen.getByRole("tab"));
	await userEvent.click(screen.getByRole("button", { name: "Done" }));
	expect(screen.queryByRole("dialog")).toBeNull();
});

it("closes on Escape without the chart letting go of its pins", async () => {
	stubWidth(true);
	render(<Page />);
	await openLists();
	// The chart listens for Escape on the document.
	const heard = vi.fn<(event: KeyboardEvent) => void>();
	document.addEventListener("keydown", heard);
	await userEvent.keyboard("{Escape}");
	document.removeEventListener("keydown", heard);
	expect(screen.queryByRole("dialog")).toBeNull();
	expect(heard).not.toHaveBeenCalled();
});

it("closes when the window crosses between the two", async () => {
	const width = stubWidth(true);
	render(<Page />);
	await openLists();
	width.matches = false;
	act(() => {
		width.dispatchEvent(new Event("change"));
	});
	expect(screen.queryByRole("dialog")).toBeNull();
});
