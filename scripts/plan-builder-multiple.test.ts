import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import googleResearch from "../research/plans/google.json";
import { FamilyIdSchema } from "../src/domain/model.ts";
import { requireValue } from "../src/lib/requireValue.ts";
import { reportedMultiple } from "./cap-source.ts";
import {
	alpha,
	build,
	planEntry,
	researchRow,
	SOURCE,
	TODAY,
	WEEKS_PER_MONTH,
} from "./plan-builder-fixtures.ts";
import { ResearchPlanSchema } from "./plan-builder.ts";
import { PLAN_FAMILIES, type PlanEntry } from "./plan-families.ts";

const beta = Schema.decodeSync(FamilyIdSchema)("beta");
const someone = { by: "Someone", url: SOURCE };

describe("a reported multiple of the price", () => {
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
});

describe("a boosted family", () => {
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
		expect(weekly[beta]).toBeCloseTo(260 / WEEKS_PER_MONTH);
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
});

describe("a deal-priced reported multiple", () => {
	it("caps a deal-priced plan at its list price's multiple", () => {
		const deal = { ...someone, multiple: 13, listPriceUsd: 20 };
		const row = researchRow({ monthlyPriceUsd: 5 });
		const cap = build(row, planEntry(reportedMultiple(deal))).reportedCap;
		expect(cap?.weeklyCapApiUsdByFamily[alpha]).toBe(260 / WEEKS_PER_MONTH);
		expect(cap?.basis).toMatch(/13x the \$20 list price/);
	});

	it("gives every Google AI Pro plan, deal or not, Pro's 23x $19.99 cap", () => {
		const proWeekly = (23 * 19.99) / (52 / 12);
		const families = new Map<string, PlanEntry>(Object.entries(PLAN_FAMILIES));
		const pro = Schema.decodeUnknownSync(Schema.Array(ResearchPlanSchema))(
			googleResearch,
		).filter(
			(row) =>
				row.planId.startsWith("google-ai-pro") && families.has(row.planId),
		);
		expect(pro.length).toBeGreaterThan(1);
		for (const row of pro) {
			const entry = requireValue(families.get(row.planId), row.planId);
			const caps = build(row, entry).reportedCap?.weeklyCapApiUsdByFamily;
			expect(Object.values(caps ?? {})).toHaveLength(entry.families.length);
			for (const cap of Object.values(caps ?? {}))
				expect(cap).toBeCloseTo(proWeekly, 6);
		}
	});
});
