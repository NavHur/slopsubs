// What the answer may claim while some plan has no known cap.

import { describe, expect, it } from "vite-plus/test";
import {
	apiUsd,
	opus,
	plan,
	pro,
	ranked,
	recommend,
} from "#/domain/recommend-test-fixtures";
import { familyName } from "./families";
import { fitInputs } from "./fit";
import { said } from "./weekCopyFixtures";

const unsized = plan("unsized", { monthlyPriceUsd: 8 });

/** What is said of a week of Opus on that budget. */
function saidOf(week: number, budget: number, plans = [unsized, pro]) {
	const inputs = fitInputs({ models: [opus], amount: week, budget });
	const workload = { ...apiUsd(week, [opus]), monthlyBudgetUsd: budget };
	return said(ranked(recommend(plans, workload)), inputs);
}

function sentence(...week: Parameters<typeof saidOf>): string {
	return saidOf(...week).sentence;
}

describe("a plan in budget with no known cap", () => {
	it("keeps the answer from saying no plan includes the model", () => {
		expect(sentence(10_000, 8, [unsized])).toBe(
			`No plan we can size within your $8 budget includes ${familyName(opus)}.`,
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

describe("a plan that costs less than the answer, with no known cap", () => {
	const known = "isn't known yet.";

	it("is named beside the answer, within the budget or over it", () => {
		const words = "unsized costs less, but its cap isn't known yet.";
		expect(saidOf(200, 20).note).toContain(words);
		expect(saidOf(200, 5).note).toContain(words);
	});

	it("is counted with the others", () => {
		const other = plan("other", { monthlyPriceUsd: 9 });
		expect(saidOf(200, 20, [unsized, other, pro]).note).toContain(
			"2 plans cost less, but their caps aren't known yet.",
		);
	});

	it("isn't spoken of once it costs more, or no plan holds the week", () => {
		const dearer = { ...unsized, monthlyPriceUsd: 80 };
		expect(saidOf(200, 100, [dearer, pro]).note).not.toContain(known);
		expect(saidOf(10_000, 20).note).not.toContain(known);
	});
});
