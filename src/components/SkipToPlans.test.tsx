// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vite-plus/test";
import { samples } from "#/data";
import { planValue } from "#/domain/value";
import { plansPriced } from "#/lib/promos";
import { PlanList, PlanRows, SkipToPlans } from "./Sidebar";

afterEach(cleanup);

it.each([true, false])(
	"promos=%s takes the first Tab and moves focus to the first plan's checkbox",
	async (promos) => {
		const plans = plansPriced(promos);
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
					selected={[]}
					styles={new Map()}
					view={{ api: true, promos }}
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
			screen
				.getByRole("group", { name: "Plans" })
				.querySelector('input[type="checkbox"]'),
		);
		await user.keyboard(" ");
		expect(toggled).toEqual([first.id]);
		expect(window.location.hash).toBe("");
	},
);

it("moves focus to the plans' group when there is no plan to check", async () => {
	const user = userEvent.setup();
	render(
		<>
			<SkipToPlans onShowPlans={() => {}} />
			<PlanRows
				plans={[]}
				selected={[]}
				styles={new Map()}
				view={{ api: false, promos: false }}
				onToggle={() => {}}
				onViewChange={() => {}}
			/>
		</>,
	);
	await user.click(screen.getByRole("link", { name: "Skip to plans" }));
	expect(document.activeElement).toBe(
		screen.getByRole("group", { name: "Plans" }),
	);
});
