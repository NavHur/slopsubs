// @vitest-environment happy-dom
import { TEST_PROMO } from "./promoFixture";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Plan } from "#/domain/model";
import { pagePlot } from "#/lib/pagePlot";
import { plansPriced } from "#/lib/promos";
import { parseViewSearch } from "#/lib/view";
import { PromoToggle } from "./PromoToggle";

afterEach(cleanup);

/** The plan's best tasks a week, with promo pricing on or off. */
function mostTasks(plan: Plan, promos: boolean): number {
	const view = parseViewSearch({ plans: [plan.id], promos });
	const chart = pagePlot(view).charts["tasks-per-week"];
	if (chart.kind !== "draws") throw new Error(chart.reason);
	return Math.max(
		...chart.drawn[0].rows.flatMap((row) => row.efforts.map((e) => e.value)),
	);
}

function onLab(lab: string) {
	return plansPriced(true).filter((plan) => plan.lab === lab);
}

describe("the promo pricing toggle", () => {
	it("turns promo pricing off", async () => {
		const onViewChange = vi.fn<(patch: { promos: boolean }) => void>();
		render(<PromoToggle view={{ promos: true }} onViewChange={onViewChange} />);
		await userEvent.click(
			screen.getByRole("checkbox", { name: "Promo pricing" }),
		);
		expect(onViewChange).toHaveBeenCalledWith({ promos: false });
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
