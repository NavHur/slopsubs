// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { plans } from "#/data";
import type { Plan } from "#/domain/model";
import { parseViewSearch } from "#/lib/view";
import { viewPlot } from "#/lib/viewPlotFixture";
import { fixturePlans, promotedPlans, TEST_PROMO } from "./promoFixture";
import { PromoToggle } from "./PromoToggle";

afterEach(cleanup);

/** The plan's best tasks a week, with usage promotions counted or not. */
function mostTasks(plan: Plan, promos: boolean): number {
	const view = parseViewSearch({ plans: [plan.id], promos });
	const chart = viewPlot(view, fixturePlans(promos)).charts["tasks-per-week"];
	if (chart.kind !== "draws") throw new Error(chart.reason);
	return Math.max(
		...chart.drawn[0].rows.flatMap((row) => row.efforts.map((e) => e.value)),
	);
}

function onLab(lab: string) {
	return promotedPlans.filter((plan) => plan.lab === lab);
}

describe("the checkbox for usage promotions", () => {
	it("keeps fixture promotions off the shared plans", () => {
		for (const plan of promotedPlans) expect(plans).not.toContain(plan);
	});
	it("turns them off", async () => {
		const onChange = vi.fn<(promos: boolean) => void>();
		render(<PromoToggle plans={promotedPlans} promos onChange={onChange} />);
		await userEvent.click(
			screen.getByRole("checkbox", { name: "Count usage promotions" }),
		);
		expect(onChange).toHaveBeenCalledWith(false);
	});

	it("doubles the tasks a week of every Claude plan, and of no Codex plan", () => {
		for (const plan of onLab("anthropic"))
			expect(mostTasks(plan, true)).toBeCloseTo(
				TEST_PROMO.usageFactor * mostTasks(plan, false),
			);
		for (const plan of onLab("openai"))
			expect(mostTasks(plan, true)).toBe(mostTasks(plan, false));
	});
});
