// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { FitSearch } from "#/lib/fit";
import { requireValue } from "#/lib/requireValue";
import { useWeek, type WeekHandle } from "./useWeek";
import type { WeekPatch } from "./useWeekFit";
import { usual } from "./weekFixtures";

afterEach(cleanup);

/** The week for a link, as the page and its charts reach it. */
function mount(fit: FitSearch) {
	const ref = createRef<WeekHandle>();
	const onChange = vi.fn<(patch: WeekPatch) => void>();
	const { result } = renderHook(() =>
		useWeek({ ref, benchmark: "intelligence", fit, onChange }),
	);
	const { chooseBenchmark } = requireValue(ref.current, "the week's handle");
	return { result, onChange, chooseBenchmark };
}

describe("the benchmark, chosen in the charts", () => {
	it("leaves a week in dollars as it was", () => {
		const { onChange, chooseBenchmark } = mount({ models: [usual] });
		act(() => chooseBenchmark("omniscience"));
		expect(onChange).toHaveBeenCalledExactlyOnceWith({
			benchmark: "omniscience",
		});
	});

	it("counts a week of tasks again, as the question's own unit does", () => {
		const week: FitSearch = { models: [usual], unit: "tasks", amount: 100 };
		const [charts, question] = [mount(week), mount(week)];
		act(() => charts.chooseBenchmark("omniscience"));
		act(() => question.result.current.measureIn("omniscience"));
		const [patch] = requireValue(charts.onChange.mock.lastCall, "a write");
		expect(patch).toMatchObject({ benchmark: "omniscience" });
		expect(patch.fit?.amount).not.toBe(100);
		expect(question.onChange).toHaveBeenCalledExactlyOnceWith(patch);
	});
});
