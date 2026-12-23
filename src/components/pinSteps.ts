import { fireEvent, screen } from "@testing-library/react";
import { expect } from "vite-plus/test";
import { type LinkedPins, NO_LINKED_PINS } from "#/lib/view";

const DETAILS = { name: "Close details" };

export function openPointDetails() {
	const [point] = screen.getAllByRole("button", {
		name: /effective cost per task/,
	});
	fireEvent.click(point);
	expect(screen.getByRole("button", DETAILS)).toBeTruthy();
}

/** Pins the first model, returning its tag's name. */
function pinFirstModel(): string {
	const [tag] = screen.getAllByRole("button", { name: /^Highlight / });
	const name = tag.getAttribute("aria-label") ?? "";
	fireEvent.click(tag);
	expect(tag.getAttribute("aria-pressed")).toBe("true");
	return name;
}

export function expectNothingPinned(name: string) {
	const redrawn = screen.getByRole("button", { name });
	expect(redrawn.getAttribute("aria-pressed")).toBe("false");
	expect(screen.queryByRole("button", DETAILS)).toBeNull();
}

export function pinWithDetails(): string {
	const name = pinFirstModel();
	openPointDetails();
	return name;
}

export function expectPinsForgotten(pins: LinkedPins) {
	expect(pins).toEqual(NO_LINKED_PINS);
	expect(screen.queryAllByRole("button", { name: /^Highlight / })).toEqual([]);
}
