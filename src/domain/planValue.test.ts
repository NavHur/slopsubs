import { describe, expect, it } from "vite-plus/test";
import type { FamilyId, LimitSample, Plan } from "./model";
import { familyId, planId } from "./test-ids";
import {
	atRegularUsage,
	planValue,
	promotionsOn,
	WEEKS_PER_MONTH,
} from "./value";

const opus = familyId("claude-opus-5-5");
const fable = familyId("claude-fable-5-2");
const sonnet = familyId("claude-sonnet-5-5");
const maxPlan = planId("claude-max-20x");

const plan: Plan = {
	id: maxPlan,
	vendor: "Anthropic",
	lab: "anthropic",
	label: "Max 20x",
	monthlyPriceUsd: 200,
	harnesses: ["Claude Code"],
	families: [opus],
	limits: "weekly cap",
	includedApiCreditUsd: 0,
	allowanceKind: "rate-window",
	thirdPartyHarnessAllowed: false,
	confidence: "primary",
	sourceUrl: "https://example.com/pricing",
	reportedCap: null,
	publishedAllowance: null,
	weeklyShareByFamily: {},
	maxEffortByFamily: {},
	promotionByFamily: {},
};

const reportedCap = {
	weeklyCapApiUsdByFamily: { [opus]: 1000 },
	by: "Theo",
	url: "https://example.com/video",
	basis: "estimate",
};

const publishedAllowance = {
	apiUsdPerMonthByFamily: { [opus]: 52 },
	url: "https://example.com/limits",
	basis: "monthly usage by model",
};

function sample(start: number, end: number, apiUsd: number): LimitSample {
	return {
		plan: maxPlan,
		from: "2026-10-12T00:00:00Z",
		to: "2026-10-12T06:00:00Z",
		startUsedPercent: start,
		endUsedPercent: end,
		apiUsd,
		apiUsdByFamily: { [opus]: apiUsd },
		host: "mac",
	};
}

/** The family's value on the plan, which the test expects to be known. */
function valueOf(p: Plan, family: FamilyId, samples: LimitSample[] = []) {
	const value = planValue(p, samples).families.get(family);
	if (!value) throw new Error(`no value for ${family}`);
	return value;
}

describe("planValue capacity", () => {
	it("prices a reported cap as an estimate, by who reached it", () => {
		const { capacity } = planValue({ ...plan, reportedCap }, []);
		expect(capacity).toEqual({ kind: "reported", report: reportedCap });
		expect(valueOf({ ...plan, reportedCap }, opus)).toEqual({
			allowance: {
				apiUsd: 1000,
				capApiUsd: 1000,
				basis: "estimated",
				source: "estimate",
				by: "Theo",
				share: 1,
				fillsFaster: null,
			},
			valueMultiple: (1000 * WEEKS_PER_MONTH) / 200,
		});
	});

	it("averages a published monthly allowance over the weeks of a month", () => {
		expect(valueOf({ ...plan, publishedAllowance }, opus)).toEqual({
			allowance: {
				apiUsd: 12,
				capApiUsd: 12,
				basis: "published",
				source: "monthly usage by model",
				share: 1,
				fillsFaster: null,
			},
			valueMultiple: 52 / 200,
		});
	});

	it("prefers a vendor's published allowance over a reported cap", () => {
		const both = { ...plan, reportedCap, publishedAllowance };
		expect(planValue(both, []).capacity.kind).toBe("published");
		expect(valueOf(both, opus).allowance.basis).toBe("published");
	});
});

describe("planValue measured capacity", () => {
	it("extrapolates pooled samples to a full gauge, over any other figure", () => {
		const samples = [sample(10, 20, 150), sample(40, 50, 50)];
		const value = planValue(
			{ ...plan, reportedCap, publishedAllowance },
			samples,
		);
		expect(value.capacity).toMatchObject({
			kind: "measured",
			weeklyCapApiUsdByFamily: { [opus]: 1000 },
			sampleCount: 2,
		});
		expect(value.families.get(opus)?.allowance.basis).toBe("measured");
	});
});

describe("planValue sampled and unmeasured", () => {
	it("draws no Plan line from an unmeasured cap", () => {
		const value = planValue(plan, []);
		expect(value.capacity).toEqual({ kind: "unmeasured" });
		expect(value.families.size).toBe(0);
	});

	it("leaves out a listed family the published allowance doesn't cover", () => {
		const value = planValue(
			{ ...plan, families: [opus, fable], publishedAllowance },
			[],
		);
		expect([...value.families.keys()]).toEqual([opus]);
	});
});

const perModel = {
	...reportedCap,
	weeklyCapApiUsdByFamily: { [opus]: 1000, [sonnet]: 1000, [fable]: 400 },
};

const claude = {
	...plan,
	families: [opus, sonnet, fable],
	reportedCap: perModel,
};

const doubled = {
	summary: "2x usage",
	endsOn: "2027-01-03",
	url: "https://example.com/holiday",
	usageFactor: 2,
};

const holiday: Plan = {
	...plan,
	families: [opus, fable],
	includedApiCreditUsd: 200,
	weeklyShareByFamily: { [fable]: 0.5 },
	reportedCap: {
		...reportedCap,
		weeklyCapApiUsdByFamily: { [opus]: 1000, [fable]: 400 },
	},
	promotionByFamily: { [opus]: doubled, [fable]: doubled },
};

describe("planValue per family", () => {
	it("holds a capped family to its share without cutting its multiple", () => {
		const capped = { ...claude, weeklyShareByFamily: { [fable]: 0.5 } };
		const { allowance, valueMultiple } = valueOf(capped, fable);
		expect(allowance).toMatchObject({
			apiUsd: 200,
			capApiUsd: 400,
			share: 0.5,
		});
		expect(valueMultiple).toBeCloseTo((400 * WEEKS_PER_MONTH) / 200);
	});

	it("says a family fills the gauge faster than the first fullest one", () => {
		expect(valueOf(claude, fable).allowance.fillsFaster).toEqual({
			times: 2.5,
			than: opus,
		});
		expect(valueOf(claude, sonnet).allowance.fillsFaster).toBeNull();
	});

	it("counts bundled API credit into the multiple", () => {
		const withCredit = { ...plan, reportedCap, includedApiCreditUsd: 200 };
		expect(valueOf(withCredit, opus).valueMultiple).toBeCloseTo(
			(1000 * WEEKS_PER_MONTH + 200) / 200,
		);
	});

	it("counts a running promotion through the allowance it raises", () => {
		const promoted = {
			...plan,
			families: [opus, sonnet],
			publishedAllowance: {
				...publishedAllowance,
				apiUsdPerMonthByFamily: { [opus]: 30, [sonnet]: 60 },
			},
			promotionByFamily: {
				[sonnet]: {
					summary: "double usage",
					endsOn: "2026-12-31",
					url: "https://example.com/promo",
				},
			},
		};
		expect(valueOf(promoted, sonnet).valueMultiple).toBeCloseTo(
			2 * valueOf(promoted, opus).valueMultiple,
		);
	});
});

describe("planValue usage promotions", () => {
	it("multiplies the cap by a usage promotion, but not the bundled API credit", () => {
		const value = valueOf(holiday, opus);
		expect(value.allowance.apiUsd).toBe(2000);
		expect(value.valueMultiple).toBeCloseTo(
			(2000 * WEEKS_PER_MONTH + 200) / 200,
		);
	});

	it("keeps a promoted family's share and its fill rate against the others", () => {
		expect(valueOf(holiday, fable).allowance).toMatchObject({
			apiUsd: 400,
			capApiUsd: 800,
			fillsFaster: { times: 2.5, than: opus },
		});
	});

	it("values a plan at its regular cap without its usage promotions", () => {
		const regular = atRegularUsage(holiday);
		expect(regular.promotionByFamily).toEqual({});
		expect(valueOf(regular, opus).allowance.apiUsd).toBe(1000);
	});

	it("keeps a promotion its cap figures already count at regular usage", () => {
		const { usageFactor: _, ...counted } = doubled;
		const promotionByFamily = { [opus]: counted, [fable]: doubled };
		expect(
			atRegularUsage({ ...holiday, promotionByFamily }).promotionByFamily,
		).toEqual({ [opus]: counted });
	});

	it("lists one offer on several families once", () => {
		expect(promotionsOn(holiday, [opus, fable])).toEqual([doubled]);
		expect(promotionsOn(holiday, [sonnet])).toEqual([]);
	});

	it("lists promotions with one page and wording but different end dates apart", () => {
		const later = { ...doubled, endsOn: "2027-01-10" };
		const promotionByFamily = { [opus]: doubled, [fable]: later };
		expect(
			promotionsOn({ ...holiday, promotionByFamily }, [opus, fable]),
		).toEqual([doubled, later]);
	});
});

describe("planValue efforts served", () => {
	it("serves a family up to its effort cap, and any effort without one", () => {
		const capped: Plan = { ...claude, maxEffortByFamily: { [fable]: "high" } };
		const value = planValue(capped, []);
		expect(value.serves(fable, "high")).toBe(true);
		expect(value.serves(fable, "xhigh")).toBe(false);
		expect(value.serves(opus, "max")).toBe(true);
	});

	it("serves a family from its effort minimum up, and other families unbounded", () => {
		const floored: Plan = { ...claude, minEffortByFamily: { [opus]: "low" } };
		const value = planValue(floored, []);
		expect(value.serves(opus, "low")).toBe(true);
		expect(value.serves(opus, "high")).toBe(true);
		expect(value.serves(opus, "minimal")).toBe(false);
		expect(value.serves(opus, "none")).toBe(false);
		expect(value.serves(fable, "none")).toBe(true);
	});

	it("serves no effort of a family the plan doesn't list", () => {
		expect(planValue(plan, []).serves(sonnet, "low")).toBe(false);
	});

	it("serves a listed family whose cap is unmeasured", () => {
		const capped: Plan = { ...plan, maxEffortByFamily: { [opus]: "high" } };
		const value = planValue(capped, []);
		expect(value.families.has(opus)).toBe(false);
		expect(value.serves(opus, "high")).toBe(true);
		expect(value.serves(opus, "xhigh")).toBe(false);
	});
});
