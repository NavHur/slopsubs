// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { FitSearch } from "#/lib/fit";
import type { ChartPick, ChartSelection } from "#/lib/fitCharts";
import { familyId, planId } from "../testPlan";
import { PlanFitSection } from "./PlanFitSection";

afterEach(cleanup);

const opus = familyId("claude-opus-5-6");
const astra = familyId("gpt-6-3-astra");
/** $50 a week of Astra: four plans fit, one more than the charts take. */
const FOUR_FIT: FitSearch = { models: [astra], amount: 50 };
const fable = familyId("claude-fable-5-2");

const SAMPLE_CHARTS: ChartSelection = {
	plans: ["claude-max-20x", "chatgpt-pro-200", "opencode-go"].map((id) =>
		planId(id),
	),
	families: [opus, fable],
	api: true,
	hiddenReasoning: [],
};

/** A finished quiz's result, as a shared link with `fit` opens it. */
function mountResult(fit: FitSearch, shown = SAMPLE_CHARTS) {
	const onShow = vi.fn<(pick: ChartPick) => void>();
	function result(selection: ChartSelection) {
		return (
			<PlanFitSection
				benchmark="intelligence"
				promos={false}
				fit={fit}
				onChange={vi.fn<() => void>()}
				charts={{ shown: selection, onShow }}
			/>
		);
	}
	const { rerender } = render(result(shown));
	return {
		changeSelection: (next: ChartSelection) => rerender(result(next)),
		onShow,
		user: userEvent.setup(),
	};
}

function action() {
	return screen.queryByRole("button", { name: /in the charts/ });
}

describe("Show in the charts, on the quiz result", () => {
	it("puts the three cheapest plans that fit and the chosen model in the charts", async () => {
		const { onShow, user } = mountResult(FOUR_FIT);
		await user.click(
			screen.getByRole("button", { name: "Show the 3 cheapest in the charts" }),
		);
		expect(onShow).toHaveBeenCalledOnce();
		expect(onShow.mock.lastCall?.[0]).toMatchObject({
			plans: ["chatgpt-plus", "chatgpt-pro-100", "chatgpt-pro-200"],
			families: [astra],
		});
	});

	it("names no cap when every plan that fits goes in", () => {
		mountResult({ budget: 100 });
		expect(action()?.textContent).toBe("Show these in the charts");
	});

	it("still offers the plans when paying per token is cheaper", () => {
		mountResult({ models: [astra], amount: 1 });
		expect(screen.getByText(/Paying per token is cheaper/)).toBeTruthy();
		expect(action()?.textContent).toBe("Show the 3 cheapest in the charts");
	});

	it("is absent when no plan fits", () => {
		mountResult({ models: [fable], amount: 5000 });
		expect(action()).toBeNull();
	});

	it("says the charts show the result once they do, until they change", () => {
		const shown: ChartSelection = {
			plans: ["chatgpt-pro-200", "chatgpt-plus", "chatgpt-pro-100"].map((id) =>
				planId(id),
			),
			families: [astra],
			api: true,
			hiddenReasoning: [],
		};
		const { onShow, changeSelection } = mountResult(FOUR_FIT, shown);
		const button = action();
		expect(button?.textContent).toBe("Shown in the charts");
		expect(button?.hasAttribute("disabled")).toBe(true);
		expect(onShow).not.toHaveBeenCalled();

		changeSelection({ ...shown, families: [astra, fable] });
		expect(action()?.textContent).toBe("Show the 3 cheapest in the charts");
		expect(action()?.hasAttribute("disabled")).toBe(false);
	});
});
