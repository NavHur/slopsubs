// What the answer may claim while some plan in budget has no known cap.

import { describe, expect, it } from "vite-plus/test";
import {
	apiUsd,
	opus,
	plan,
	pro,
	ranked,
	recommend,
} from "#/domain/recommend-test-fixtures";
import { fitInputs } from "./fit";
import { said } from "./weekCopyFixtures";

const unsized = plan("unsized", { monthlyPriceUsd: 8 });

function headline(week: number, budget: number, plans = [unsized, pro]) {
	const inputs = fitInputs({ models: [opus], amount: week, budget });
	const workload = { ...apiUsd(week, [opus]), monthlyBudgetUsd: budget };
	return said(ranked(recommend(plans, workload)), inputs).headline;
}

describe("a plan in budget with no known cap", () => {
	it("keeps the answer from saying no plan includes the model", () => {
		expect(headline(10_000, 8, [unsized])).toBe(
			"No plan we can size within your $8 budget includes Opus 5.5.",
		);
	});

	it("keeps it from saying no plan in budget covers the week", () => {
		expect(headline(200, 10)).toContain(
			"No plan we can size within your $10 budget does.",
		);
	});

	it("narrows which plan gets furthest, and which cost less", () => {
		expect(headline(10_000, 20)).toContain(
			"gets furthest of the plans we can size on your $20 budget",
		);
		expect(headline(1, 20)).toContain(
			"less than any plan we can size that covers it",
		);
	});
});
