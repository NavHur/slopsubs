// @vitest-environment happy-dom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { RangeChart, type RangeRow } from "./RangeChart";

afterEach(cleanup);

const units = {
	format: (value: number) => `${value}`,
	axisLabel: "Tasks a week (log scale)",
	spoken: "tasks a week",
};

function row(id: string, values: number[]): RangeRow {
	return {
		id,
		label: id,
		color: "red",
		footing: "plan",
		dots: values.map((value, i) => ({ id: `e${i}`, label: `e${i}`, value })),
	};
}

const dot = (rowLabel: string, name: string) =>
	within(
		screen.getByRole("group", { name: new RegExp(`^${rowLabel}`) }),
	).getByRole("button", {
		name: new RegExp(`^${name}:`),
	});

describe("RangeChart, keyboard", () => {
	it("is one Tab stop whose arrow keys move along a row and between rows", async () => {
		const user = userEvent.setup();
		render(
			<RangeChart
				groups={[
					{ id: "pro", rows: [row("Opus", [10, 20, 40])] },
					{ id: "max", rows: [row("Fable", [5, 50])] },
				]}
				units={units}
			/>,
		);
		const chart = screen.getByRole("group", { name: units.axisLabel });
		const stops = within(chart)
			.getAllByRole("button")
			.filter((b) => b.getAttribute("tabindex") === "0");
		expect(stops).toEqual([dot("Opus", "e0")]);

		await user.tab();
		await user.keyboard("{End}");
		expect(document.activeElement).toBe(dot("Opus", "e2"));
		await user.keyboard("{ArrowDown}");
		expect(chart).toContain(document.activeElement);
		expect(
			within(screen.getByRole("group", { name: /^Fable/ })).getAllByRole(
				"button",
			),
		).toContain(document.activeElement);
		await user.keyboard("{Home}");
		expect(document.activeElement).toBe(dot("Fable", "e0"));
		// The focused dot reads its figure in place of the row's range.
		expect(chart.textContent).toContain("e0 5");
	});
});

it.each(["Enter", " "])(
	"activates only the focused group's dot with %j",
	async (key) => {
		const user = userEvent.setup();
		render(
			<RangeChart
				groups={[
					{ id: "pro", rows: [row("Opus", [10, 20])] },
					{ id: "max", rows: [row("Opus", [30, 40])] },
				]}
				units={units}
			/>,
		);
		await user.tab();
		const first = screen.getByRole("button", { name: "e0: 10 tasks a week" });
		fireEvent.mouseLeave(first);
		expect(screen.queryByText("e0 10")).toBeNull();
		expect(fireEvent.keyDown(first, { key })).toBe(false);
		expect(screen.getByText("e0 10")).toBeTruthy();
		expect(screen.queryByText("e0 30")).toBeNull();
	},
);
