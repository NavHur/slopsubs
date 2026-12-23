import { describe, expect, it } from "vite-plus/test";
import {
	credit,
	goTier,
	tierLadder,
	weeklyCredits,
	UNMEASURED,
} from "./cap-source.ts";
import {
	SOURCE,
	alpha,
	researchRow,
	planEntry,
	build,
	promotion,
	creditPlan,
	creditRow,
} from "./plan-builder-fixtures.ts";

function creditEntry(families: string[]) {
	return planEntry(credit(creditPlan()), { families });
}

describe("a plan with a published credit", () => {
	it("ships the credit valued at list price, and no reported cap", () => {
		const plan = build(creditRow, planEntry(credit(creditPlan())));
		expect(plan.publishedAllowance).toEqual({
			apiUsdPerMonthByFamily: { alpha: 30 },
			url: SOURCE,
			basis: "$30 of usage for $20",
		});
		expect(plan.reportedCap).toBeNull();
	});

	it("counts the promotions of only the models it includes", () => {
		expect(build(creditRow, creditEntry(["alpha"])).promotionByFamily).toEqual(
			{},
		);
		const both = build(creditRow, creditEntry(["alpha", "beta"]));
		expect(both.promotionByFamily).toEqual({
			beta: promotion("2026-11-30"),
		});
		expect(both.publishedAllowance?.apiUsdPerMonthByFamily.beta).toBe(60);
	});

	it("refuses a credit on a research row that says rate-window", () => {
		expect(() => build(researchRow(), planEntry(credit(creditPlan())))).toThrow(
			"plan: it has a credit, but its research row says rate-window",
		);
	});

	it("refuses a credit research row whose entry has no credit", () => {
		expect(() => build(creditRow, planEntry(UNMEASURED))).toThrow(
			"plan: a credit plan needs its sourced credit",
		);
	});

	it("refuses a credit citing a page its research row does not list", () => {
		const uncited = credit(creditPlan({ url: "https://example.com/other" }));
		expect(() => build(creditRow, planEntry(uncited))).toThrow(
			"plan: its credit figure cites https://example.com/other, which its research row does not list",
		);
	});
});

describe("an OpenCode Go tier", () => {
	const pricing = {
		usageUsd: { alpha: [10, 40] },
		offListRates: {},
		promos: {},
		url: "https://example.com/go",
	} satisfies Parameters<typeof goTier>[0];

	it("ships its tier's published usage from the Go page", () => {
		const plan = build(researchRow(), planEntry(goTier(pricing, 1)));
		expect(plan.publishedAllowance?.apiUsdPerMonthByFamily).toEqual({
			alpha: 40,
		});
		expect(plan.publishedAllowance?.url).toBe(pricing.url);
		expect(plan.reportedCap).toBeNull();
	});
});

function quota(url: string) {
	return weeklyCredits({
		weeklyCredits: 1000,
		rates: { alpha: [20, 100] },
		by: "Vendor",
		url,
		basis: "1,000 weekly credits",
	});
}

describe("a weekly credit quota", () => {
	it("caps each model at the tokens its credits buy, priced at list", () => {
		// 1,000 credits at a 40-credit blend buy 25 MTok, $4 a MTok at list.
		const cap = build(researchRow(), planEntry(quota(SOURCE))).reportedCap;
		expect(cap?.weeklyCapApiUsdByFamily[alpha]).toBe(100);
		expect(cap?.by).toBe("Vendor");
	});

	it("refuses credits citing a page its research row does not list", () => {
		const uncited = planEntry(quota("https://example.com/other"));
		expect(() => build(researchRow(), uncited)).toThrow(
			"plan: its weekly credits figure cites https://example.com/other",
		);
	});
});

describe("a tier ladder", () => {
	const top = {
		label: "Top",
		base: "Base",
		times: 10,
		cap: {
			weeklyCapApiUsdByFamily: { alpha: 1000 },
			by: "Someone",
			url: "https://example.com/top",
			basis: "Someone measured Top",
		},
	};

	it("scales the measured tier's cap to the plan's tier, under its label", () => {
		const entry = planEntry(tierLadder(top, 5), { shortLabel: "Mid" });
		const cap = build(researchRow(), entry).reportedCap;
		expect(cap?.weeklyCapApiUsdByFamily[alpha]).toBe(500);
		expect(cap?.basis).toBe(
			"Someone measured Top, scaled from Top's 10x Base to Mid's 5x Base",
		);
	});

	it("ships the measured tier's own figures and basis on that tier", () => {
		const cap = build(
			researchRow(),
			planEntry(tierLadder(top, 10)),
		).reportedCap;
		expect(cap).toEqual(top.cap);
	});

	it("refuses a model the measured tier has no figure for", () => {
		const entry = planEntry(tierLadder(top, 5), { families: ["beta"] });
		expect(() => build(researchRow(), entry)).toThrow(
			"Plan: no Top figure for beta",
		);
	});
});

describe("plan effort bounds", () => {
	it("rejects a minimum for an unlisted family", () => {
		const entry = planEntry(UNMEASURED, { minEffortByFamily: { beta: "low" } });
		expect(() => build(researchRow(), entry)).toThrow(/unlisted family beta/);
	});

	it("rejects a minimum above the family maximum", () => {
		const entry = planEntry(UNMEASURED, {
			minEffortByFamily: { alpha: "high" },
			maxEffortByFamily: { alpha: "low" },
		});
		expect(() => build(researchRow(), entry)).toThrow(
			/alpha minimum effort high exceeds maximum low/,
		);
	});
});

describe("an unmeasured plan", () => {
	it("ships no cap, allowance or promotion", () => {
		const plan = build(researchRow(), planEntry(UNMEASURED));
		expect(plan.reportedCap).toBeNull();
		expect(plan.publishedAllowance).toBeNull();
		expect(plan.promotionByFamily).toEqual({});
	});

	it("ships the entry's own shares, effort limits and API credit", () => {
		const entry = planEntry(UNMEASURED, {
			includedApiCreditUsd: 100,
			weeklyShareByFamily: { alpha: 0.5 },
			maxEffortByFamily: { alpha: "xhigh" },
		});
		expect(build(researchRow(), entry)).toMatchObject({
			includedApiCreditUsd: 100,
			weeklyShareByFamily: { alpha: 0.5 },
			maxEffortByFamily: { alpha: "xhigh" },
		});
	});
});
