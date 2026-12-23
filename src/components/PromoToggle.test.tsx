// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Plan } from "#/domain/model";
import { pagePlot } from "#/lib/pagePlot";
import { parseViewSearch } from "#/lib/view";
import { fixturePlans, promotedPlans } from "./promoFixture";
import { PromoToggle } from "./PromoToggle";

afterEach(cleanup);

/** The plan's best tasks a week, with promo pricing on or off. */
function mostTasks(plan: Plan, promos: boolean): number {
	const view = parseViewSearch({ plans: [plan.id], promos });
	const chart = pagePlot(view, fixturePlans(view.promos)).charts[
		"tasks-per-week"
	];
	if (chart.kind !== "draws") throw new Error(chart.reason);
	return Math.max(
		...chart.drawn[0].rows.flatMap((row) => row.efforts.map((e) => e.value)),
	);
}

describe("the promo pricing toggle", () => {
	it("turns promo pricing off", async () => {
		const onViewChange = vi.fn();
		render(
			<PromoToggle
				plans={promotedPlans}
				view={{ promos: true }}
				onViewChange={onViewChange}
			/>,
		);
		await userEvent.click(
			screen.getByRole("checkbox", { name: "Promo pricing" }),
		);
		expect(onViewChange).toHaveBeenCalledWith({ promos: false });
	});

	it("doubles the tasks a week of every Claude plan, and of no Codex plan", () => {
		const onLab = (lab: string) =>
			promotedPlans.filter((plan) => plan.lab === lab);
		for (const plan of onLab("anthropic"))
			expect(mostTasks(plan, true)).toBeCloseTo(2 * mostTasks(plan, false));
		for (const plan of onLab("openai"))
			expect(mostTasks(plan, true)).toBe(mostTasks(plan, false));
	});
});
