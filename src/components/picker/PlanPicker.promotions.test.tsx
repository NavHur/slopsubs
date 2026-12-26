// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { samples } from "#/data";
import type { FamilyId, Plan, Promotion } from "#/domain/model";
import { familyName, FRONTIER_FAMILIES } from "#/lib/families";
import { requireValue } from "#/lib/requireValue";
import { planId, testPlan } from "../testPlan";
import { Picking } from "./PickingFixture";
import { row } from "./planRowFixtures";
import { vendorPromotions } from "./vendorPromotions";

afterEach(cleanup);

const [doubled, regular] = FRONTIER_FAMILIES;

const OFFER: Promotion = {
	summary: "Double usage",
	url: "https://example.com/promo",
	endsOn: "2027-01-03",
	usageFactor: 2,
};

const EVERY_MODEL = "2× promo";
const ONE_MODEL = `${familyName(doubled)} 2× promo`;

/** An estimated plan for two models, with OFFER on some of them. */
function planWith(label: string, promoted: readonly FamilyId[]): Plan {
	return testPlan({
		id: planId(label),
		label,
		families: [doubled, regular],
		reportedCap: {
			weeklyCapApiUsdByFamily: { [doubled]: 60, [regular]: 60 },
			by: "Someone",
			url: "https://example.com/cap",
			basis: "13x its price in usage",
		},
		promotionByFamily: Object.fromEntries(
			promoted.map((family) => [family, OFFER]),
		),
	});
}

function promoLinks(planRow: HTMLElement) {
	return within(planRow)
		.queryAllByRole("link", { name: /promo$/ })
		.map((link) => link.textContent);
}

describe("a promotion in the plan list", () => {
	it("is named once, in its vendor's heading, when every plan there has it", () => {
		const plans = ["Small", "Large"].map((label) =>
			planWith(label, [doubled, regular]),
		);
		render(<Picking plans={plans} />);
		const link = screen.getByRole("link", { name: EVERY_MODEL });
		expect(link.closest("li")).toBeNull();
		expect(link.getAttribute("href")).toBe("https://example.com/promo");
		expect(link.title).toBe("Until Jan 3, 2027: Double usage");
	});

	it("names the models it is limited to", () => {
		render(<Picking plans={[planWith("Small", [doubled])]} />);
		expect(screen.getByRole("link", { name: ONE_MODEL })).toBeTruthy();
	});

	it("stays on its plan's row when another plan lacks it", () => {
		render(
			<Picking plans={[planWith("With", [doubled]), planWith("No", [])]} />,
		);
		expect(promoLinks(row("With"))).toEqual([ONE_MODEL]);
		expect(promoLinks(row("No"))).toEqual([]);
	});

	it("is on each row when plans limit it to different models", () => {
		const plans = [
			planWith("Narrow", [doubled]),
			planWith("Wide", [doubled, regular]),
		];
		render(<Picking plans={plans} />);
		expect(promoLinks(row("Narrow"))).toEqual([ONE_MODEL]);
		expect(promoLinks(row("Wide"))).toEqual([EVERY_MODEL]);
		expect(screen.getAllByRole("link", { name: /promo$/ })).toHaveLength(2);
	});
});

it("reaches a vendor's own links by Tab before that vendor's plans", async () => {
	const small = planWith("Small", [doubled, regular]);
	render(<Picking plans={[small]} />);
	const user = userEvent.setup();
	await user.tab();
	expect(document.activeElement?.textContent).toBe(EVERY_MODEL);
	await user.tab();
	expect(document.activeElement?.textContent).toBe(`${small.vendor}: Pricing`);
	await user.tab();
	expect(document.activeElement).toBe(
		within(row("Small")).getByRole("checkbox"),
	);
});

it("finds no promotions for an empty vendor", () => {
	expect(vendorPromotions([])).toEqual({ shared: [], rows: [] });
});

it("says how much of the gauge a measured multiple was read over, and still names its promotion", () => {
	const plan = planWith("Measured", [doubled, regular]);
	samples.push({
		plan: plan.id,
		from: "2026-11-01T00:00:00Z",
		to: "2026-11-02T00:00:00Z",
		startUsedPercent: 0,
		endUsedPercent: 50,
		apiUsd: 100,
		apiUsdByFamily: { [doubled]: 100 },
		host: "test",
	});
	try {
		render(<Picking plans={[plan]} />);
		const multiple = requireValue(
			row("Measured").querySelector<HTMLElement>("[title*='gauge observed']"),
			"a measured multiple",
		);
		expect(multiple.title).toContain("50% of the weekly gauge observed");
		expect(screen.getByRole("link", { name: EVERY_MODEL })).toBeTruthy();
	} finally {
		samples.pop();
	}
});
