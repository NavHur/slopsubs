// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { Segmented } from "./Segmented";

afterEach(cleanup);

const OPTIONS = [
	{ value: "log", label: "Log" },
	{ value: "linear", label: "Linear" },
] as const;

it("says which choice is on, and reports the one pressed", async () => {
	const onChange = vi.fn<(value: "log" | "linear") => void>();
	render(
		<Segmented
			label="Scale"
			options={OPTIONS}
			value="log"
			onChange={onChange}
		/>,
	);
	expect(screen.getByRole("group", { name: "Scale" })).toBeTruthy();
	expect(
		screen.getByRole("button", { name: "Log", pressed: true }),
	).toBeTruthy();
	await userEvent.click(
		screen.getByRole("button", { name: "Linear", pressed: false }),
	);
	expect(onChange).toHaveBeenCalledWith("linear");
});
