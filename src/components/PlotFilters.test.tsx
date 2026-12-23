// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { BENCHMARK_IDS, type BenchmarkId } from "#/domain/enums";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { PickerTab } from "./PickerTabs";
import { PlotFilters } from "./PlotFilters";

afterEach(cleanup);

function renderFilters() {
	const onBenchmarkChange = vi.fn<(id: BenchmarkId) => void>();
	const onOpenPicker =
		vi.fn<(tab: PickerTab, opener: HTMLButtonElement) => void>();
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
		expect(values.toSorted()).toEqual(BENCHMARK_IDS.toSorted());
		const cognition = within(select).getByRole("group", { name: "Cognition" });
		expect(within(cognition).getAllByRole("option")).toHaveLength(1);
	});

	// A closed select on a phone truncates the end of a label, not its start.
	it("starts each FrontierCode option with its source", () => {
		const { select } = renderFilters();
		const names = within(select)
			.getAllByRole("option", { name: /FrontierCode/ })
			.map((option) => option.textContent);
		expect(names.toSorted()).toEqual([
			"AA FrontierCode 2.0",
			"Cognition FrontierCode 2.0",
		]);
		expect(BENCHMARK_VIEWS.frontiercode.chartTitle).toBe(
			"Effective cost vs FrontierCode 2.0 (Cognition)",
		);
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
