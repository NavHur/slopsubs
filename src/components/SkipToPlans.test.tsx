// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vite-plus/test";
import { samples } from "#/data";
import { planValue } from "#/domain/value";
import { plansPriced } from "#/lib/promos";
import { PlanList, SkipToPlans } from "./Sidebar";

afterEach(cleanup);

it("takes the first Tab and moves focus to the plans, whose first checkbox is the next Tab", async () => {
	// At regular prices: a promotion puts its link before a vendor's first plan.
	const plans = plansPriced(false);
	const first = plans.find(
		(plan) => planValue(plan, samples).capacity.kind !== "unmeasured",
	);
	if (!first) throw new Error("fixture needs a measured plan");
	const toggled: string[] = [];
	const user = userEvent.setup();
	render(
		<>
			<SkipToPlans onShowPlans={() => {}} />
			<button type="button">A chart control</button>
			<PlanList
				plans={plans}
				selected={[]}
				styles={new Map()}
				view={{ api: true, promos: true }}
				onToggle={(id) => toggled.push(id)}
				onViewChange={() => {}}
			/>
		</>,
	);
	await user.tab();
	expect(document.activeElement).toBe(
		screen.getByRole("link", { name: "Skip to plans" }),
	);
	await user.keyboard("{Enter}");
	expect(document.activeElement).toBe(
		screen.getByRole("group", { name: "Plans" }),
	);
	await user.tab();
	await user.keyboard(" ");
	expect(toggled).toEqual([first.id]);
	expect(window.location.hash).toBe("");
});
