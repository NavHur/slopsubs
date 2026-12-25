import { Effect, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { BenchmarkDatasetSchema } from "../src/domain/model.ts";
import { credit, goTier, tierLadder, UNMEASURED } from "./cap-source.ts";
import {
	SOURCE,
	TODAY,
	researchRow,
	planEntry,
	build,
	promotion,
	creditPlan,
	creditRow,
} from "./plan-builder-fixtures.ts";
import {
	buildPlans as buildPlansEffect,
	type ResearchPlan,
} from "./plan-builder.ts";
import type { PlanEntry } from "./plan-families.ts";

const usagePromotion = { ...promotion("2026-11-30"), usageFactor: 2 };

function covering(entry: PlanEntry, family: string): PlanEntry {
	return {
		...entry,
		usagePromotion: { offer: usagePromotion, families: [family] },
	};
}

describe("a usage promotion", () => {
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
		usagePromotion: { offer: usagePromotion },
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

	it("covers only the families it names, which the plan must list", () => {
		const some = covering(entry, "beta");
		expect(build(researchRow(), some).promotionByFamily).toEqual({
			beta: usagePromotion,
		});
		expect(() => build(researchRow(), covering(entry, "gamma"))).toThrow(
			"plan: usage promotion for unlisted gamma",
		);
	});

	it("is refused past its end date, or uncited by the research row", () => {
		expect(() => build(researchRow(), entry, "2026-12-01")).toThrow(
			"plan: the alpha promotion ended on 2026-11-30",
		);
		const uncited = { ...usagePromotion, url: "https://example.com/other" };
		expect(() =>
			build(researchRow(), { ...entry, usagePromotion: { offer: uncited } }),
		).toThrow(
			"plan: its usage promotion figure cites https://example.com/other",
		);
	});
});

function promoted(endsOn: string) {
	return planEntry(
		credit(
			creditPlan({
				promos: { beta: { rates: [2, 10], promotion: promotion(endsOn) } },
			}),
		),
		{ families: ["alpha", "beta"] },
	);
}

describe("a plan's dates", () => {
	it("rejects a usage promotion masking an expired credit discount", () => {
		expect(() =>
			build(creditRow, {
				...promoted("2026-11-19"),
				usagePromotion: { offer: usagePromotion },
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

const { models } = Schema.decodeUnknownSync(BenchmarkDatasetSchema)({
	fetchedAt: `${TODAY}T00:00:00Z`,
	source: SOURCE,
	frontier: {},
	models: [
		{
			id: "alpha",
			family: "alpha",
			name: "Alpha",
			lab: "lab",
			labName: "Lab",
			deprecated: false,
			effort: "default",
			effortLabel: "Default",
			effortOrder: 0,
			score: null,
			costPerTaskUsd: null,
			tokensPerTask: null,
			secondsPerTask: null,
			inputPricePerMTokUsd: 2,
			outputPricePerMTokUsd: 10,
		},
	],
});

function buildPlans(
	research: ResearchPlan[],
	entries: Record<string, PlanEntry>,
) {
	return Effect.runSync(
		buildPlansEffect({ research, entries, models, today: TODAY }),
	);
}

describe("the plan set", () => {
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
