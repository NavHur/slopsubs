// @vitest-environment happy-dom
import { RouterContextProvider } from "@tanstack/react-router";
import { cleanup, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Plan } from "#/domain/model";
import { planValue } from "#/domain/value";
import { ANY_FAMILIES, type FitSearch } from "#/lib/fit";
import { AUTO, type Picks } from "#/lib/linkedPicks";
import { parseViewSearch } from "#/lib/view";
import { getRouter } from "#/router";
import { useComparison } from "../page/useComparison";
import { planId, testPlan } from "../testPlan";
import { large, medium, small, spoken, usual } from "../week/weekFixtures";
import { PlansSection } from "./PlansSection";

afterEach(cleanup);

type Page = { plans: readonly Plan[]; compared?: Picks; fit?: FitSearch };

/** The section over a few plans, as the page with every plan mounts it. */
function Plans({ plans, compared = AUTO, fit }: Page) {
	const view = { ...parseViewSearch({}), plans: compared, fit };
	const [values] = useState(() => plans.map((plan) => planValue(plan, [])));
	const [onChange] = useState(() => vi.fn<() => void>());
	const comparison = useComparison({ view, values, onChange });
	return <PlansSection view={view} comparison={comparison} />;
}

function mount(page: Page) {
	render(
		<RouterContextProvider router={getRouter()}>
			<Plans {...page} />
		</RouterContextProvider>,
	);
}

/** An unsized plan, which runs everything the week asks for. */
const unsized = testPlan({
	id: planId("unsized"),
	label: "Unsized",
	families: [...ANY_FAMILIES, usual],
	reportedCap: null,
});

/** The heads of the table's rows, with the groups' own. */
function rowHeads(): string[] {
	const table = within(screen.getByRole("table"));
	return table
		.getAllByRole("row")
		.slice(1)
		.map((row) => spoken(row.children[0]));
}

const ESTIMATED = ", Estimated cap";

describe("the table of every plan", () => {
	it("puts the compared plans over the others, each cheapest first", () => {
		mount({
			plans: [large, small, medium],
			compared: [large.id],
			fit: { among: [usual], amount: 250, have: medium.id },
		});
		expect(rowHeads()).toEqual([
			"Compared plans",
			`$100 Large${ESTIMATED}`,
			"Every other plan",
			`$20 Small${ESTIMATED}`,
			`$50 Medium${ESTIMATED}You pay for this`,
			"Pay per token, a month",
		]);
	});

	it("says why a compared plan has no box", () => {
		mount({
			plans: [small, unsized],
			compared: [small.id, unsized.id],
			fit: { among: [usual], amount: 250 },
		});
		const row = screen.getByRole("row", { name: /Unsized/ });
		expect(within(row).queryAllByRole("cell")).toEqual([]);
		expect(spoken(row)).toContain("Nobody knows");
	});
});

it("lists the plans left out when none can be sized", () => {
	mount({ plans: [unsized] });
	expect(screen.queryByRole("table")).toBeNull();
	expect(screen.getByText("With no known cap yet: Unsized.")).toBeTruthy();
});
