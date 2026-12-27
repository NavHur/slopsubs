// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { testPlan } from "#/components/testPlan";
import type { ValuePoint } from "#/domain/value";
import { PointDetails } from "./PointDetails";
import { benchmark as view, point } from "./valueFixtures";

afterEach(cleanup);

const plan = testPlan({
	promotionByFamily: {
		[point.benchmark.family]: {
			summary: "Usage counts half",
			endsOn: "2027-01-03",
			url: "https://example.com/holiday",
			usageFactor: 2,
		},
	},
});

const promoted: ValuePoint = {
	...point,
	pricing: {
		kind: "plan",
		plan,
		allowance: {
			apiUsd: 100,
			capApiUsd: 100,
			basis: "estimated",
			source: "estimate",
			by: "Theo",
			share: 1,
			fillsFaster: null,
		},
		valueMultiple: 3,
	},
};

/** Shows the promoted point's details. */
function show(pinned: boolean) {
	render(
		<PointDetails
			point={promoted}
			selected={null}
			pinned={pinned}
			onClose={vi.fn<() => void>()}
			compare={{ armed: false, toggle: vi.fn<() => void>() }}
			view={view}
		/>,
	);
}

describe("the sources in a plan point's details", () => {
	it("link the plan's price, cap and promotion", () => {
		show(true);
		const links = screen.getAllByRole<HTMLAnchorElement>("link");
		expect(links.map((link) => link.href)).toEqual(
			expect.arrayContaining([plan.sourceUrl, "https://example.com/holiday"]),
		);
		expect(links.some((l) => l.textContent.endsWith("Promo source"))).toBe(
			true,
		);
	});

	it("are names to read, with nothing to focus, until the details are pinned", () => {
		show(false);
		expect(screen.getByText("Promo source")).toBeTruthy();
		expect(screen.getByText("Artificial Analysis")).toBeTruthy();
		expect(screen.queryAllByRole("link")).toEqual([]);
	});
});
