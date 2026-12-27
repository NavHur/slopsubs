// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vite-plus/test";
import type { FitSearch } from "#/lib/fit";
import type { ChartPick, ChartSelection } from "#/lib/weekCharts";
import { planId, testPlan } from "../testPlan";
import { LinkedWeek } from "./LinkedWeekFixture";
import {
	answer,
	estimated,
	rarer,
	large,
	medium,
	usual,
	PLANS,
	small,
} from "./weekFixtures";

afterEach(cleanup);

const FOUR_PLANS = [
	...PLANS,
	testPlan({
		id: planId("huge"),
		label: "Huge",
		monthlyPriceUsd: 200,
		families: [usual],
		reportedCap: estimated({ [usual]: 5000 }),
	}),
];

function mount(fit: FitSearch, shown?: ChartSelection, plans = FOUR_PLANS) {
	const onShow = vi.fn<(pick: ChartPick) => void>();
	render(<LinkedWeek plans={plans} fit={fit} shown={shown} onShow={onShow} />);
	return onShow;
}

function action() {
	return screen.queryByRole("button", { name: /^Chart the /u });
}

it("puts the three cheapest plans that fit, and the week's model, in the charts", async () => {
	const onShow = mount({ amount: 250 });
	await userEvent.click(
		screen.getByRole("button", {
			name: "Chart the 3 cheapest that hold the week",
		}),
	);
	expect(onShow).toHaveBeenCalledOnce();
	expect(onShow.mock.lastCall?.[0]).toMatchObject({
		plans: [small.id, medium.id, large.id],
		families: [usual],
	});
});

it("doesn't count them when every plan that fits goes in", () => {
	mount({ amount: 1500 });
	expect(action()?.textContent).toBe("Chart the 2 plans that hold the week");
});

it("still offers the plans when paying per token is cheaper", () => {
	mount({ amount: 1 });
	expect(answer()).toContain("Paying per token costs less");
	expect(action()?.textContent).toBe("Chart the 3 cheapest that hold the week");
});

it("names the one plan there is", () => {
	mount({ amount: 250 }, undefined, [small]);
	expect(action()?.textContent).toBe("Chart the plan that holds the week");
});

it("is gone when no plan fits", () => {
	mount({ models: [rarer], amount: 5000 });
	expect(action()).toBeNull();
});

it("leads to the charts that already show them", async () => {
	const onShow = mount(
		{ amount: 250 },
		{
			plans: [large.id, small.id, medium.id],
			families: [usual],
			api: true,
			hiddenReasoning: [],
		},
	);
	await userEvent.click(
		screen.getByRole("button", { name: "See them in the charts" }),
	);
	expect(onShow).toHaveBeenCalledOnce();
});
