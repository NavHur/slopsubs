// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vite-plus/test";
import { plans, samples } from "#/data";
import { planValue } from "#/domain/value";
import { PlanList, SkipToPlans } from "./Sidebar";

afterEach(cleanup);

it("takes the first Tab and moves focus to the plans, whose first checkbox is the next Tab", async () => {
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
				showApi
				onToggle={(id) => toggled.push(id)}
				onToggleApi={() => {}}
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
