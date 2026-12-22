// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { FamilyId, PlanId } from "#/domain/model";
import type { FitSearch } from "#/lib/fit";
import type { ChartPick, ChartSelection } from "#/lib/fitCharts";
import { PlanFitSection } from "./PlanFitSection";

afterEach(cleanup);

const opus = "claude-opus-5-6" as FamilyId;
const astra = "gpt-6-3-astra" as FamilyId;
/** $50 a week of Astra: four plans fit, one more than the charts take. */
const FOUR_FIT: FitSearch = { models: [astra], amount: 50 };
const fable = "claude-fable-5-2" as FamilyId;

const SAMPLE_CHARTS: ChartSelection = {
	plans: ["claude-max-20x", "chatgpt-pro-200", "opencode-go"] as PlanId[],
	families: [opus, fable],
	api: true,
	hiddenReasoning: [],
};

/** A finished quiz's result, as a shared link with `fit` opens it. */
function mountResult(fit: FitSearch, shown = SAMPLE_CHARTS) {
	const onShow = vi.fn<(pick: ChartPick) => void>();
	const result = (selection: ChartSelection) => (
		<PlanFitSection
			benchmark="intelligence"
			promos={false}
			fit={fit}
			onChange={() => {}}
			charts={{ shown: selection, onShow }}
		/>
	);
	const { rerender } = render(result(shown));
	return {
		changeSelection: (next: ChartSelection) => rerender(result(next)),
		onShow,
		user: userEvent.setup(),
	};
}

const action = () => screen.queryByRole("button", { name: /in the charts/ });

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
			plans: ["chatgpt-pro-200", "chatgpt-plus", "chatgpt-pro-100"] as PlanId[],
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
