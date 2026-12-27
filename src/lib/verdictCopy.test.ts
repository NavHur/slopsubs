import { describe, expect, it } from "vite-plus/test";
import { testPlan } from "#/components/testPlan";
import type { FamilyId } from "#/domain/model";
import type { PlanFit, PlanShort } from "#/domain/recommend";
import { familyId } from "#/domain/test-ids";
import { familyName } from "./families";
import {
	capOrigin,
	lastDay,
	markedPrice,
	shareCovered,
	starNote,
	toSpare,
	verdictBasis,
	verdictNotes,
	weekEnd,
} from "./verdictCopy";

const opus = familyId("claude-opus-5-6");
const fable = familyId("claude-fable-5-2");

function fit(overrides: Partial<PlanFit> = {}): PlanFit {
	return {
		kind: "fits",
		plan: testPlan(),
		families: [opus],
		basis: "estimated",
		weeks: 1 / 0.37,
		creditUsdPerMonth: 0,
		...overrides,
	};
}

function short(overrides: Partial<PlanShort> = {}): PlanShort {
	return {
		kind: "short",
		plan: testPlan(),
		families: [opus],
		basis: "estimated",
		weeks: 0.5,
		binding: opus,
		restUsdPerMonth: 40,
		...overrides,
	};
}

describe("a plan's price", () => {
	const secondary = testPlan({ confidence: "secondary" });

	it("keeps its cents, and is starred when its source isn't the vendor", () => {
		expect(markedPrice(testPlan({ monthlyPriceUsd: 199.99 }))).toBe("$199.99");
		expect(markedPrice(secondary)).toBe("$20*");
	});

	it("comes with what the star means, only where there is one", () => {
		expect(starNote([testPlan(), secondary])).toBe(
			"*\u00A0The price comes from secondary sources.",
		);
		expect(starNote([secondary, testPlan({ confidence: "unverified" })])).toBe(
			"*\u00A0The price comes from secondary or unverified sources.",
		);
		expect(starNote([testPlan()])).toBeNull();
	});
});

describe("how a plan's week ends", () => {
	it("is about right for an estimated cap, and exact for a published one", () => {
		expect(toSpare(fit())).toBe("about 63% to spare");
		expect(toSpare(fit({ basis: "published" }))).toBe("63% to spare");
		expect(lastDay(short())).toBe("around Thursday");
		expect(lastDay(short({ basis: "measured" }))).toBe("on Thursday");
	});

	it("never says 0% or 100% to spare, and keeps the estimate in words", () => {
		expect(toSpare(fit({ weeks: 1.001 }))).toBe("just about nothing to spare");
		expect(toSpare(fit({ weeks: 1000 }))).toBe("just about all of it to spare");
		const published = { basis: "published" as const };
		expect(toSpare(fit({ ...published, weeks: 1.001 }))).toBe(
			"almost nothing to spare",
		);
		expect(toSpare(fit({ ...published, weeks: 1000 }))).toBe(
			"almost all of it to spare",
		);
	});

	it("names the day the cap runs out, Monday to Sunday", () => {
		const days = [0.001, 1 / 7, 0.72, 0.9999].map((weeks) =>
			lastDay(short({ weeks, basis: "published" })),
		);
		expect(days).toEqual([
			"on Monday",
			"on Tuesday",
			"on Saturday",
			"on Sunday",
		]);
	});

	it("comes with the part of the week it holds", () => {
		const [half, none, all] = [0.5, 0.002, 0.998].map((weeks) =>
			shareCovered(short({ weeks })),
		);
		expect(half).toBe("about 50% of the week");
		expect(none).toBe("just about none of the week");
		expect(all).toBe("just about all of the week");
		expect(shareCovered(short({ basis: "published" }))).toBe("50% of the week");
	});

	it("reads as one phrase beside the plan", () => {
		expect(weekEnd(fit())).toBe("about 63% to spare");
		expect(weekEnd(short())).toBe("runs out around Thursday");
	});
});

/** What a plan that lasts half the week leaves to pay for. */
const rest =
	"Holds about 50% of the week. The rest would cost about $40 a month at API prices.";

describe("what a verdict rests on besides its cap", () => {
	it("is how far a plan that runs out goes, and what it leaves to pay for", () => {
		expect(verdictNotes(short(), false)).toEqual([rest]);
	});

	it("names the model that runs out first in a mix", () => {
		const families: FamilyId[] = [opus, fable];
		expect(verdictNotes(short({ families, binding: fable }), false)).toEqual([
			`${familyName(fable)} runs out first.`,
			rest,
		]);
	});

	it("names the flagship a plan was sized on", () => {
		expect(verdictNotes(fit(), true)).toEqual([
			`Worked out on ${familyName(opus)}.`,
		]);
		expect(verdictNotes(fit(), false)).toEqual([]);
	});
});

describe("the API credit that comes with a plan", () => {
	const credited = testPlan({ includedApiCreditUsd: 100 });

	it("counts in its box", () => {
		const counted =
			"The box counts the $100 a month of API credit that comes with it.";
		expect(verdictNotes(fit({ plan: credited }), false)).toEqual([counted]);
		expect(verdictNotes(short({ plan: credited }), false)).toEqual([
			rest,
			counted,
		]);
	});

	it("is named with how much of it the week uses", () => {
		const drawn = fit({ plan: credited, creditUsdPerMonth: 43.3 });
		expect(verdictNotes(drawn, false)).toEqual([
			"Uses about $43.30 of the $100 a month of API credit that comes with it.",
		]);
	});

	it("is never about for a cap that is no estimate", () => {
		const published = { basis: "published" as const };
		const drawn = { ...published, plan: credited, creditUsdPerMonth: 43.3 };
		const notes = [
			...verdictNotes(short(published), false),
			...verdictNotes(fit(drawn), false),
		];
		expect(notes).toEqual([
			"Holds 50% of the week. The rest would cost $40 a month at API prices.",
			"Uses $43.30 of the $100 a month of API credit that comes with it.",
		]);
	});
});

describe("what a verdict rests on, in a few words", () => {
	it("is how its cap is known", () => {
		expect(verdictBasis(fit())).toBe("Estimated cap.");
		expect(verdictBasis(short({ basis: "published" }))).toBe("Published cap.");
	});

	it("adds a promotion that raises the cap of a model it ran", () => {
		const promoted = testPlan({
			promotionByFamily: {
				[opus]: {
					summary: "Double usage",
					endsOn: "2027-01-03",
					url: "https://example.com/promo",
					usageFactor: 2,
				},
			},
		});
		expect(verdictBasis(fit({ plan: promoted }))).toBe(
			"Estimated cap. Includes promo pricing.",
		);
		expect(verdictBasis(fit({ plan: promoted, families: [fable] }))).toBe(
			"Estimated cap.",
		);
	});
});

describe("where a cap comes from", () => {
	const url = "https://example.com/cap";

	it("says who estimated it, and that we haven't measured it", () => {
		const plan = testPlan({
			reportedCap: {
				by: "Theo",
				url,
				basis: "Theo's measurement",
				weeklyCapApiUsdByFamily: { [opus]: 300 },
			},
		});
		expect(capOrigin(plan, "estimated")).toMatch(
			/^Theo's measurement\. .*not/i,
		);
	});

	it("says a published allowance is averaged over the weeks of a month", () => {
		const plan = testPlan({
			publishedAllowance: {
				url,
				basis: "The pricing page",
				apiUsdPerMonthByFamily: { [opus]: 100 },
			},
		});
		expect(capOrigin(plan, "published")).toMatch(
			/^The pricing page, averaged over the weeks of a month\. /,
		);
	});

	it("claims a measurement only for a measured cap", () => {
		expect(capOrigin(testPlan(), "measured")).toBe(
			"Measured from our own usage samples.",
		);
	});
});
