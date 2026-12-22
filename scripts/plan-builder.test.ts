import { Effect, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import googleResearch from "../research/plans/google.json";
import type { BenchmarkPoint, FamilyId } from "../src/domain/model.ts";
import {
	type CapSource,
	credit,
	goTier,
	reportedMultiple,
	tierLadder,
	UNMEASURED,
	weeklyCredits,
} from "./cap-source.ts";
import type { CreditPlan } from "./credit-plans.ts";
import type { TokenRates } from "./list-price.ts";
import {
	buildPlan as buildPlanEffect,
	buildPlans as buildPlansEffect,
	ResearchPlan,
} from "./plan-builder.ts";
import { PlanDataError } from "./plan-data-error.ts";
import { PLAN_FAMILIES, type PlanEntry } from "./plan-families.ts";

const WEEKS_PER_MONTH = 52 / 12;
const SOURCE = "https://example.com/plan";
const TODAY = "2026-11-20";
const alpha = "alpha" as FamilyId;

// Alpha blends to $4 a MTok at list, beta to $8.
const LIST: Record<string, TokenRates> = { alpha: [2, 10], beta: [4, 20] };
const listRates = (family: string) =>
	family in LIST
		? Effect.succeed(LIST[family])
		: Effect.fail(new PlanDataError({ message: `${family}: unlisted` }));

function researchRow(over: Partial<ResearchPlan> = {}): ResearchPlan {
	return {
		vendor: "Vendor",
		planId: "plan",
		label: "Plan",
		monthlyPriceUsd: 20,
		harnesses: ["Vendor CLI"],
		limits: "a weekly cap",
		allowanceKind: "rate-window",
		availability: "on-sale",
		thirdPartyHarnessAllowed: true,
		sources: [{ url: SOURCE, accessed: "2026-11-01" }],
		confidence: "primary",
		...over,
	};
}

function planEntry(
	cap: CapSource,
	over: Partial<Omit<PlanEntry, "cap">> = {},
): PlanEntry {
	return { lab: "lab", vendor: "Vendor", families: ["alpha"], cap, ...over };
}

const build = (row: ResearchPlan, entry: PlanEntry, today = TODAY) =>
	Effect.runSync(buildPlanEffect(row, entry, { listRates, today }));

const promotion = (endsOn: string) => ({
	summary: "beta at half price",
	endsOn,
	url: SOURCE,
});

const creditPlan = (over: Partial<CreditPlan> = {}): CreditPlan => ({
	monthlyCredit: 30,
	unit: "usd",
	rates: {},
	promos: { beta: { rates: [2, 10], promotion: promotion("2026-11-30") } },
	url: SOURCE,
	basis: (priceUsd) => `$30 of usage for $${priceUsd}`,
	...over,
});
const creditRow = researchRow({ allowanceKind: "credit" });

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
		const entry = (families: string[]) =>
			planEntry(credit(creditPlan()), { families });
		expect(build(creditRow, entry(["alpha"])).promotionByFamily).toEqual({});
		const both = build(creditRow, entry(["alpha", "beta"]));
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
		usageUsd: { alpha: [10, 40] as [number, number] },
		offListRates: {},
		promos: {},
		url: "https://example.com/go",
	};

	it("ships its tier's published usage from the Go page", () => {
		const plan = build(researchRow(), planEntry(goTier(pricing, 1)));
		expect(plan.publishedAllowance?.apiUsdPerMonthByFamily).toEqual({
			alpha: 40,
		});
		expect(plan.publishedAllowance?.url).toBe(pricing.url);
		expect(plan.reportedCap).toBeNull();
	});
});

describe("a reported multiple of the price", () => {
	const someone = { by: "Someone", url: SOURCE };

	it("caps every model at the multiple of the price, over a month's weeks", () => {
		const entry = planEntry(reportedMultiple({ ...someone, multiple: 13 }), {
			families: ["alpha", "beta"],
		});
		const cap = build(researchRow(), entry).reportedCap;
		expect(cap?.weeklyCapApiUsdByFamily).toEqual({
			alpha: 260 / WEEKS_PER_MONTH,
			beta: 260 / WEEKS_PER_MONTH,
		});
		expect(cap?.basis).toBe(
			"Someone: 13x the price, $260 a month of API-priced inference",
		);
	});

	const boost = {
		factor: 3,
		url: "https://example.com/boost",
		note: "alpha gets 3x",
	};
	const boosted = planEntry(
		reportedMultiple({
			...someone,
			multiple: 13,
			boostByFamily: { alpha: boost },
		}),
		{ families: ["alpha", "beta"] },
	);
	const citation = { url: boost.url, accessed: TODAY };

	it("scales only the boosted family and keeps its source separate", () => {
		const row = researchRow({ sources: [...researchRow().sources, citation] });
		const cap = build(row, boosted).reportedCap;
		const weekly = cap?.weeklyCapApiUsdByFamily ?? {};
		expect(weekly[alpha]).toBeCloseTo((3 * 260) / WEEKS_PER_MONTH);
		expect(weekly["beta" as FamilyId]).toBeCloseTo(260 / WEEKS_PER_MONTH);
		expect(cap).toMatchObject({
			url: SOURCE,
			basis: "Someone: 13x the price, $260 a month of API-priced inference",
			boostByFamily: { alpha: boost },
		});
	});

	it("requires the research row to cite both the multiple and the boost", () => {
		expect(() => build(researchRow(), boosted)).toThrow(
			/boost.*example.com\/boost/,
		);
		expect(() => build(researchRow({ sources: [citation] }), boosted)).toThrow(
			/multiple.*example.com\/plan/,
		);
	});

	it("rejects a boost for a family the plan does not serve", () => {
		const entry = planEntry(
			reportedMultiple({
				...someone,
				multiple: 13,
				boostByFamily: { beta: boost },
			}),
		);
		expect(() => build(researchRow(), entry)).toThrow(/Plan.*boost.*beta/);
	});

	it("caps a deal-priced plan at its list price's multiple", () => {
		const deal = { ...someone, multiple: 13, listPriceUsd: 20 };
		const row = researchRow({ monthlyPriceUsd: 5 });
		const cap = build(row, planEntry(reportedMultiple(deal))).reportedCap;
		expect(cap?.weeklyCapApiUsdByFamily[alpha]).toBe(260 / WEEKS_PER_MONTH);
		expect(cap?.basis).toMatch(/13x the \$20 list price/);
	});

	it("gives every Google AI Pro plan, deal or not, Pro's 23x $19.99 cap", () => {
		const proWeekly = (23 * 19.99) / (52 / 12);
		const pro = Schema.decodeUnknownSync(Schema.Array(ResearchPlan))(
			googleResearch,
		).filter(
			(row) =>
				row.planId.startsWith("google-ai-pro") && row.planId in PLAN_FAMILIES,
		);
		expect(pro.length).toBeGreaterThan(1);
		for (const row of pro) {
			const caps = build(row, PLAN_FAMILIES[row.planId]).reportedCap
				?.weeklyCapApiUsdByFamily;
			expect(Object.values(caps ?? {})).toHaveLength(
				PLAN_FAMILIES[row.planId].families.length,
			);
			for (const cap of Object.values(caps ?? {}))
				expect(cap).toBeCloseTo(proWeekly, 6);
		}
	});
});

describe("a weekly credit quota", () => {
	const quota = (url: string) =>
		weeklyCredits({
			weeklyCredits: 1000,
			rates: { alpha: [20, 100] },
			by: "Vendor",
			url,
			basis: "1,000 weekly credits",
		});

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

describe("a usage promotion", () => {
	const usagePromotion = { ...promotion("2026-11-30"), usageFactor: 2 };
	const top = {
		label: "Top",
		base: "Base",
		times: 1,
		cap: {
			weeklyCapApiUsdByFamily: { alpha: 1000, beta: 500 },
			by: "Someone",
			url: SOURCE,
			basis: "Someone measured Top",
		},
	};
	const entry = planEntry(tierLadder(top, 1), {
		families: ["alpha", "beta"],
		usagePromotion,
	});

	it("covers every family and leaves the regular cap as it is", () => {
		const plan = build(researchRow(), entry);
		expect(plan.promotionByFamily).toEqual({
			alpha: usagePromotion,
			beta: usagePromotion,
		});
		expect(plan.reportedCap?.weeklyCapApiUsdByFamily).toEqual(
			top.cap.weeklyCapApiUsdByFamily,
		);
	});

	it("is refused past its end date, or uncited by the research row", () => {
		expect(() => build(researchRow(), entry, "2026-12-01")).toThrow(
			"plan: the alpha promotion ended on 2026-11-30",
		);
		const uncited = { ...usagePromotion, url: "https://example.com/other" };
		expect(() =>
			build(researchRow(), { ...entry, usagePromotion: uncited }),
		).toThrow(
			"plan: its usage promotion figure cites https://example.com/other",
		);
	});
});

describe("a plan's dates", () => {
	const promoted = (endsOn: string) =>
		planEntry(
			credit(
				creditPlan({
					promos: { beta: { rates: [2, 10], promotion: promotion(endsOn) } },
				}),
			),
			{ families: ["alpha", "beta"] },
		);

	it("rejects a usage promotion masking an expired credit discount", () => {
		expect(() =>
			build(creditRow, {
				...promoted("2026-11-19"),
				usagePromotion: { ...promotion("2026-11-30"), usageFactor: 2 },
			}),
		).toThrow("usage promotion overlaps");
	});

	it("refuses a promotion past its end date", () => {
		expect(() => build(creditRow, promoted("2026-11-19"))).toThrow(
			"plan: the beta promotion ended on 2026-11-19; delete it and rebuild the plans.",
		);
	});

	it("counts a promotion through its last day", () => {
		expect(build(creditRow, promoted(TODAY)).promotionByFamily).toHaveProperty(
			"beta",
		);
	});

	it("refuses a plan whose offer ended, and sells it through its last day", () => {
		const offer = researchRow({ offerEndsOn: "2026-12-01" });
		const entry = planEntry(UNMEASURED);
		expect(() => build(offer, entry, "2026-12-02")).toThrow(
			"plan: the offer ended on 2026-12-01; delete the plan from research/plans/ and its entry in plan-families.ts, then rebuild.",
		);
		expect(build(offer, entry, "2026-12-01").id).toBe("plan");
	});
});

describe("the plan set", () => {
	const models = [
		{ family: "alpha", inputPricePerMTokUsd: 2, outputPricePerMTokUsd: 10 },
	] as BenchmarkPoint[];
	const buildPlans = (
		research: ResearchPlan[],
		entries: Record<string, PlanEntry>,
	) =>
		Effect.runSync(
			buildPlansEffect({ research, entries, models, today: TODAY }),
		);
	const entries = { plan: planEntry(UNMEASURED) };

	it("ships the research rows an entry names, priced from the catalog", () => {
		const other = researchRow({ planId: "unlisted" });
		const go = planEntry(
			goTier(
				{
					usageUsd: { alpha: [10, 40] },
					offListRates: { alpha: [1, 5] },
					promos: {},
					url: SOURCE,
				},
				0,
			),
		);
		const plans = buildPlans([other, researchRow()], { plan: go });
		expect(plans.map((plan) => plan.id)).toEqual(["plan"]);
		expect(plans[0].publishedAllowance?.apiUsdPerMonthByFamily.alpha).toBe(20);
	});

	it("refuses an entry with no research row", () => {
		expect(() => buildPlans([], entries)).toThrow(
			"Plans not in research: plan",
		);
	});

	it("refuses an entry whose research row is off sale", () => {
		const closed = researchRow({ availability: "closed" });
		expect(() => buildPlans([closed], entries)).toThrow(
			"Plans no longer on sale can't ship: plan (closed)",
		);
	});

	it("refuses a family the catalog does not benchmark", () => {
		const beta = { plan: planEntry(UNMEASURED, { families: ["beta"] }) };
		expect(() => buildPlans([researchRow()], beta)).toThrow(
			"plan: unbenchmarked beta",
		);
	});
});
