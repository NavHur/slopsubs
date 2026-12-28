import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { testPlan } from "#/components/testPlan";
import type { ValuePoint } from "#/domain/value";
import { PointDetails } from "./PointDetails";
import { benchmark as view, point } from "./valueFixtures";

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

describe("the sources in a plan point's details", () => {
	it("link the plan's price, cap and promotion", () => {
		const html = renderToStaticMarkup(
			<PointDetails
				point={promoted}
				selected={null}
				pinned={false}
				onClose={vi.fn<() => void>()}
				compare={{ armed: false, toggle: vi.fn<() => void>() }}
				view={view}
			/>,
		);
		expect(html).toContain(`href="${plan.sourceUrl}"`);
		expect(html).toContain('href="https://example.com/holiday"');
		expect(html).toContain("Promo source");
	});
});
