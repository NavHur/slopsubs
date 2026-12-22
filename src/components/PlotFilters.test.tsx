// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { BENCHMARK_IDS } from "#/domain/enums";
import { PlotFilters } from "./PlotFilters";

afterEach(cleanup);

function renderFilters() {
	const onBenchmarkChange = vi.fn();
	const onOpenPicker = vi.fn();
	render(
		<PlotFilters
			benchmark="intelligence"
			onBenchmarkChange={onBenchmarkChange}
			counts={{ plans: 3, models: 12 }}
			onOpenPicker={onOpenPicker}
		/>,
	);
	const select = screen.getByRole("combobox", {
		name: "Benchmark that defines a task",
	});
	return { select, onBenchmarkChange, onOpenPicker };
}

describe("PlotFilters", () => {
	it("offers every benchmark once, under who publishes it", () => {
		const { select } = renderFilters();
		const values = within(select)
			.getAllByRole<HTMLOptionElement>("option")
			.map((option) => option.value);
		expect([...values].sort()).toEqual([...BENCHMARK_IDS].sort());
		const cognition = within(select).getByRole("group", { name: "Cognition" });
		expect(within(cognition).getAllByRole("option")).toHaveLength(1);
	});

	it("reports the picked benchmark", async () => {
		const { select, onBenchmarkChange } = renderFilters();
		await userEvent.selectOptions(select, "omniscience");
		expect(onBenchmarkChange).toHaveBeenCalledExactlyOnceWith("omniscience");
	});

	it.each([
		["plans", /Plans\s*3/],
		["models", /Models\s*12/],
	])("opens the picker on the %s, from that button", async (list, name) => {
		const { onOpenPicker } = renderFilters();
		const button = screen.getByRole("button", { name });
		await userEvent.click(button);
		expect(onOpenPicker).toHaveBeenCalledExactlyOnceWith(list, button);
	});
});
