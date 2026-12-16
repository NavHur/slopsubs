// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vite-plus/test";
import { plans } from "#/data";
import { PlanList, SkipToPlans } from "./Sidebar";

afterEach(cleanup);

it("takes the first Tab and moves focus to the plans, whose first checkbox is the next Tab", async () => {
	const user = userEvent.setup();
	render(
		<>
			<SkipToPlans />
			<button type="button">A chart control</button>
			<PlanList
				plans={plans}
				selected={[]}
				styles={new Map()}
				showApi
				onToggle={() => {}}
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
		screen.getByRole("heading", { name: "Plans" }),
	);
	await user.tab();
	expect(document.activeElement).toBe(screen.getAllByRole("checkbox")[0]);
	expect(window.location.hash).toBe("");
});
