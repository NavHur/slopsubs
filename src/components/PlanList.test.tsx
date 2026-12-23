// @vitest-environment happy-dom
import { TEST_PROMO } from "./promoFixture";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as Struct from "effect/Struct";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { plans } from "#/data";
import type { PlanId } from "#/domain/model";
import { requireValue } from "#/lib/requireValue";
import { toggled } from "#/lib/view";
import { PlanList, PlanRows } from "./Sidebar";

// ScrollRow listens for font loads, which happy-dom does not have.
Object.defineProperty(document, "fonts", {
	configurable: true,
	value: new EventTarget(),
});

afterEach(cleanup);

const PROMO_LINK = { name: `${TEST_PROMO.usageFactor}× promo` };

function Picker({ initial }: { initial: PlanId[] }) {
	const [selected, setSelected] = useState(initial);
	return (
		<PlanList
			selected={selected}
			styles={new Map()}
			view={{ api: true, promos: true }}
			onViewChange={vi.fn<() => void>()}
			onToggle={(id) => setSelected(toggled(selected, id))}
		/>
	);
}

function chip(name: string) {
	return screen.getByRole("button", { name: `Remove ${name}` });
}

it("unchecks a plan from its chip and moves focus to a chip that stays", async () => {
	const picked = plans.filter((plan) =>
		["claude-pro", "chatgpt-plus"].includes(plan.id),
	);
	render(<Picker initial={picked.map((plan) => plan.id)} />);
	const [pro, plus] = picked.map((plan) => plan.label);
	await userEvent.click(chip(pro));
	expect(screen.queryByRole("button", { name: `Remove ${pro}` })).toBeNull();
	expect(document.activeElement).toBe(chip(plus));

	await userEvent.click(chip(plus));
	expect(screen.getByText("No plan selected.")).toBeTruthy();
	expect(document.activeElement).toBe(
		screen.getByRole("group", { name: "Plans" }),
	);
});

it("names a promotion on every plan of a vendor once, in its heading", () => {
	render(<Picker initial={[]} />);
	const links = screen.getAllByRole("link", PROMO_LINK);
	const vendors = new Set(
		plans.filter((plan) => plan.lab === "anthropic").map((plan) => plan.vendor),
	);
	expect(links).toHaveLength(vendors.size);
	for (const vendor of vendors) {
		const heading = screen.getByRole("heading", { name: vendor });
		const header = requireValue(heading.parentElement, "vendor heading parent");
		const link = within(header).getByRole("link", PROMO_LINK);
		expect(link.closest("li")).toBeNull();
	}
});
it("tabs to a vendor-wide promo before any of that vendor's plans", async () => {
	const user = userEvent.setup();
	render(<Picker initial={[]} />);
	const [link] = screen.getAllByRole("link", PROMO_LINK);
	const vendor = requireValue(
		link.closest<HTMLElement>("fieldset > div"),
		"the link's vendor",
	);
	link.focus();
	await user.tab();
	expect(document.activeElement).toBe(
		within(vendor).getAllByRole("checkbox")[0],
	);
	await user.tab({ shift: true });
	await user.tab({ shift: true });
	expect(vendor.contains(document.activeElement)).toBe(false);
});
it("keeps an offer unique to one plan on its row", () => {
	const group = plans
		.filter((p) => p.id === "claude-pro" || p.id === "chatgpt-plus")
		.map((p) => Struct.assign(p, { vendor: "Test" }));
	render(
		<PlanRows
			plans={group}
			selected={[]}
			styles={new Map()}
			view={{ api: true, promos: true }}
			onViewChange={vi.fn<() => void>()}
			onToggle={vi.fn<() => void>()}
		/>,
	);
	const row = screen.getByRole("link", PROMO_LINK).closest("li");
	expect(row?.textContent).toContain(
		plans.find((p) => p.id === "claude-pro")?.label,
	);
});
