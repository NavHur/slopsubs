// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { samples } from "#/data";
import { planValue } from "#/domain/value";
import { plansPriced } from "#/lib/promos";
import { requireValue } from "#/lib/requireValue";
import { PlanList, PlanRows } from "./Sidebar";
import { SkipToPlans } from "./SkipToPlans";

afterEach(cleanup);

function firstMeasured(promos: boolean) {
	return requireValue(
		plansPriced(promos).find(
			(plan) => planValue(plan, samples).capacity.kind !== "unmeasured",
		),
		"a measured plan in the fixture",
	);
}

/** The skip link, something between, and the plans it skips to. */
function renderPage(promos: boolean, onToggle: (id: string) => void) {
	render(
		<>
			<SkipToPlans onShowPlans={vi.fn<() => void>()} />
			<button type="button">A chart control</button>
			<PlanList
				selected={[]}
				styles={new Map()}
				view={{ api: true, promos }}
				onToggle={onToggle}
				onViewChange={vi.fn<() => void>()}
			/>
		</>,
	);
}

function firstCheckbox() {
	return screen
		.getByRole("group", { name: "Plans" })
		.querySelector('input[type="checkbox"]');
}

it.each([true, false])(
	"promos=%s takes the first Tab and moves focus to the first plan's checkbox",
	async (promos) => {
		const toggled = vi.fn<(id: string) => void>();
		const user = userEvent.setup();
		renderPage(promos, toggled);
		await user.tab();
		expect(document.activeElement).toBe(
			screen.getByRole("link", { name: "Skip to plans" }),
		);
		await user.keyboard("{Enter}");
		expect(document.activeElement).toBe(firstCheckbox());
		await user.keyboard(" ");
		expect(toggled.mock.calls).toEqual([[firstMeasured(promos).id]]);
		expect(window.location.hash).toBe("");
	},
);

it("moves focus to the plans' group when there is no plan to check", async () => {
	const user = userEvent.setup();
	render(
		<>
			<SkipToPlans onShowPlans={vi.fn<() => void>()} />
			<PlanRows
				plans={[]}
				selected={[]}
				styles={new Map()}
				view={{ api: false, promos: false }}
				onToggle={vi.fn<() => void>()}
				onViewChange={vi.fn<() => void>()}
			/>
		</>,
	);
	await user.click(screen.getByRole("link", { name: "Skip to plans" }));
	expect(document.activeElement).toBe(
		screen.getByRole("group", { name: "Plans" }),
	);
});
