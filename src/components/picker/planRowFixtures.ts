import { screen } from "@testing-library/react";
import { requireValue } from "#/lib/requireValue";

/** The checkbox of the plan with this label; its name goes on to the price. */
export function checkbox(label: string) {
	return screen.getByRole<HTMLInputElement>("checkbox", {
		name: (name) => name.startsWith(`${label} $`),
	});
}

/** The list row of the plan with this label. */
export function row(label: string): HTMLElement {
	return requireValue(checkbox(label).closest("li"), `the row of ${label}`);
}
