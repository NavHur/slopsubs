import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import type { FamilyId } from "#/domain/model";
import type {
	PlanFit,
	PlanShort,
	RankedRecommendation as Ranked,
} from "#/domain/recommend";
import { fitInputs } from "#/lib/fit";
import { familyId, testPlan } from "../testPlan";
import { FitResults } from "./FitResults";

const argon = familyId("gemini-4-argon");
const opus = familyId("claude-opus-5-5");

/** A plan that carries a promotion on Gemini 4 Argon only. */
const promoted = testPlan({
	promotionByFamily: {
		[argon]: {
			summary: "Test bills Gemini 4 Argon at 50% off",
			endsOn: "2026-11-30",
			url: "https://example.com/model-pricing",
		},
	},
});

function fit(families: FamilyId[]): PlanFit {
	return {
		kind: "fits",
		weeks: 2,
		plan: promoted,
		families,
		basis: "published",
		capUse: 0.5,
		creditUsdPerMonth: 0,
	};
}

function short(families: FamilyId[]): PlanShort {
	return {
		kind: "short",
		weeks: 0.5,
		plan: promoted,
		families,
		basis: "published",
		binding: families[0],
		restUsdPerMonth: 10,
	};
}

function ranked(overrides: Partial<Ranked>): Ranked {
	return {
		kind: "ranked",
		priced: [],
		apiUsdPerMonth: 100,
		apiCheaper: false,
		paysOffBelow: false,
		breakEvenScale: null,
		monthlyBudgetUsd: null,
		fits: [],
		cheapestOverBudget: null,
		short: [],
		reaches: [],
		unsized: [],
		gaps: [],
		overBudget: [],
		...overrides,
	};
}

function html(result: Ranked, search: Parameters<typeof fitInputs>[0]) {
	return renderToStaticMarkup(
		<FitResults
			result={result}
			inputs={fitInputs(search)}
			benchmarkName="Intelligence Index"
		/>,
	);
}

function ranFamilies(families: FamilyId[]) {
	return ranked({ fits: [fit(families)], short: [short(families)] });
}

function overBudget(families: FamilyId[]) {
	return ranked({
		cheapestOverBudget: fit(families),
		monthlyBudgetUsd: 10,
	});
}

describe("FitResults promotions", () => {
	it("shows a row only the promotions of the models its own verdict ran, in Any flagship", () => {
		const any = { any: true };
		expect(html(ranFamilies([opus]), any)).not.toContain("Promo");
		expect(html(ranFamilies([argon]), any).match(/Promo until/g)).toHaveLength(
			2,
		);
	});

	it("shows the promotion behind the over-budget plan the headline names", () => {
		const search = { budget: 10 };
		const withPromo = html(overBudget([argon]), search);
		expect(withPromo).toContain("Test Plan does, at $20 a month.");
		expect(withPromo).toContain("Promo until Nov 30, 2026:");
		expect(withPromo).toContain("https://example.com/model-pricing");
		expect(html(overBudget([opus]), search)).not.toContain("Promo");
	});

	it("leaves out an over-budget plan's promotion when a plan in budget fits", () => {
		const result = ranked({
			fits: [fit([opus])],
			cheapestOverBudget: fit([argon]),
			monthlyBudgetUsd: 10,
		});
		expect(html(result, { budget: 10 })).not.toContain("Promo");
	});
});
