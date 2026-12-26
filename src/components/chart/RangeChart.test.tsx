// @vitest-environment happy-dom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { pressArea, takeEachOthersRoom } from "./pressAreaFixtures";
import { RangeChart } from "./RangeChart";
import type { RangeRow } from "./rangeRows";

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

function dot(rowLabel: string, name: string) {
	return within(
		screen.getByRole("group", { name: new RegExp(`^${rowLabel}`) }),
	).getByRole("button", {
		name: new RegExp(`^${name}:`),
	});
}

function tabStopsIn(chart: HTMLElement) {
	return within(chart)
		.getAllByRole("button")
		.filter((b) => b.getAttribute("tabindex") === "0");
}

/** Focus is inside the chart, on a dot of the row named `name`. */
function expectFocusInRow(chart: HTMLElement, name: RegExp) {
	expect(chart).toContain(document.activeElement);
	expect(
		within(screen.getByRole("group", { name })).getAllByRole("button"),
	).toContain(document.activeElement);
}

/** Home moves to the row's first dot, which reads its own figure. */
async function expectHomeReading(user: UserEvent, chart: HTMLElement) {
	await user.keyboard("{Home}");
	expect(document.activeElement).toBe(dot("Fable", "e0"));
	// The focused dot reads its figure in place of the row's range.
	expect(chart.textContent).toContain("e0 5");
}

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
		expect(tabStopsIn(chart)).toEqual([dot("Opus", "e0")]);

		await user.tab();
		await user.keyboard("{End}");
		expect(document.activeElement).toBe(dot("Opus", "e2"));
		await user.keyboard("{ArrowDown}");
		expectFocusInRow(chart, /^Fable/);
		await expectHomeReading(user, chart);
	});
});

it("gives a press to the nearest of two dots that all but touch", () => {
	render(
		<RangeChart
			groups={[{ id: "pro", rows: [row("Opus", [10, 10.05, 900])] }]}
			units={units}
		/>,
	);
	const targets = ["e0", "e1"].map((name) => pressArea(dot("Opus", name)));
	expect(targets[0].center).not.toEqual(targets[1].center);
	expect(takeEachOthersRoom(targets)).toBe(false);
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
