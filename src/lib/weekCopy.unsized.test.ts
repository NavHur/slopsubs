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

function sentence(week: number, budget: number, plans = [unsized, pro]) {
	const inputs = fitInputs({ models: [opus], amount: week, budget });
	const workload = { ...apiUsd(week, [opus]), monthlyBudgetUsd: budget };
	return said(ranked(recommend(plans, workload)), inputs).sentence;
}

describe("a plan in budget with no known cap", () => {
	it("keeps the answer from saying no plan includes the model", () => {
		expect(sentence(10_000, 8, [unsized])).toBe(
			"No plan we can size within your $8 budget includes Opus 5.5.",
		);
	});

	it("keeps it from saying no plan in budget holds the week", () => {
		expect(sentence(200, 10)).toContain(
			"No plan we can size within your $10 budget does.",
		);
	});

	it("narrows which plan comes closest, and which cost less", () => {
		expect(sentence(10_000, 20)).toContain(
			"comes closest to holding your week of the plans we can size on your $20 budget",
		);
		expect(sentence(1, 20)).toContain(
			"less than any plan we can size that holds your week",
		);
	});
});
