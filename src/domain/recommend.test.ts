import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { recommendPlans } from "./recommend";
import {
	opus,
	fable,
	sonnet,
	plan,
	reported,
	pro,
	max,
	small,
	big,
	point,
	POINTS,
	recommend,
	apiUsd,
	weighted,
	tasks,
	ranked,
} from "./recommend-test-fixtures";
import { familyId } from "./test-ids";

describe("recommendPlans", () => {
	it("says paying per token is cheaper for a light week", () => {
		const result = ranked(recommend([pro, max], apiUsd(3, [opus])));
		expect(result.apiUsdPerMonth).toBeCloseTo(13);
		expect(result.fits.map((f) => f.plan.id)).toEqual(["pro", "max"]);
		expect(result.apiCheaper).toBe(true);
	});

	it("puts paying per token's break-even at the cheapest plan's price", () => {
		const result = ranked(recommend([pro, max], apiUsd(3, [opus])));
		// $20 a month buys $4.62 a week at API prices, which Pro still covers.
		expect((result.breakEvenScale ?? 0) * 3).toBeCloseTo(4.615, 2);
	});

	it("quotes the last usage at which paying per token still wins", () => {
		// $5 a month covers only $2 a week, so Pro is the plan for $3 a week.
		const tiny = plan("tiny", {
			monthlyPriceUsd: 5,
			reportedCap: reported({ [opus]: 2 }),
		});
		const result = ranked(recommend([tiny, pro], apiUsd(3, [opus])));
		// $13 a month of API beats Pro's $20, and still does up to Pro's $4.62.
		expect(result.apiCheaper).toBe(true);
		expect((result.breakEvenScale ?? 0) * 3).toBeCloseTo(4.615, 2);
	});
});

describe("recommendPlans shared weekly caps", () => {
	it("holds Fable to half of Max's weekly limit while Opus fits", () => {
		const heavyFable = ranked(recommend([max], apiUsd(500, [fable])));
		expect(heavyFable.fits).toEqual([]);
		expect(heavyFable.short).toMatchObject([{ binding: fable }]);
		const sameOpus = ranked(recommend([max], apiUsd(500, [opus])));
		expect(sameOpus.fits).toMatchObject([{ plan: { id: "max" } }]);
		// Its $1,500 a week, and $23 of API credit.
		expect(sameOpus.fits[0].weeks).toBeCloseTo(1523 / 500, 3);
	});

	it("sums each family's gauge use on a shared cap", () => {
		// $900 of Opus fills 60% of the gauge, $150 of Fable 25%.
		const result = ranked(
			recommend(
				[{ ...max, includedApiCreditUsd: 0 }],
				weighted(1050, [
					[opus, 6],
					[fable, 1],
				]),
			),
		);
		expect(result.fits[0].weeks).toBeCloseTo(1 / 0.85);
	});

	it("prices the days a mix leaves, all of its models in them", () => {
		// $1,000 of Opus (67% of the gauge) and $250 of Fable (42%) overflow it.
		const result = ranked(
			recommend(
				[max],
				weighted(1250, [
					[opus, 4],
					[fable, 1],
				]),
			),
		);
		expect(result.short).toHaveLength(1);
		const [{ binding, weeks, restUsdPerMonth }] = result.short;
		expect(binding).toBe(opus);
		// The credit fills $23 a week, 3.8% of the gauge, so it stops at 103.8/108.3.
		expect(weeks).toBeCloseTo(0.9586, 3);
		expect(restUsdPerMonth).toBeCloseTo((1 - weeks) * 1250 * (52 / 12));
	});
});

describe("recommendPlans between plans at one price", () => {
	it("puts the one with more to spare first, however they are listed", () => {
		const roomier = plan("roomier", { reportedCap: reported({ [opus]: 900 }) });
		for (const plans of [
			[pro, roomier],
			[roomier, pro],
		]) {
			const { fits } = ranked(recommend(plans, apiUsd(100, [opus])));
			expect(fits.map((f) => f.plan.id)).toEqual(["roomier", "pro"]);
		}
	});

	it("does the same for the cheapest one over the budget", () => {
		const roomier = plan("roomier", { reportedCap: reported({ [opus]: 900 }) });
		const week = { ...apiUsd(100, [opus]), monthlyBudgetUsd: 10 };
		const result = ranked(recommend([pro, roomier], week));
		expect(result.cheapestOverBudget?.plan.id).toBe("roomier");
	});
});

describe("recommendPlans plan gaps", () => {
	it("spends included API credit on a small overflow", () => {
		const result = ranked(recommend([max], apiUsd(1510, [opus])));
		expect(result.fits).toHaveLength(1);
		expect(result.fits[0].creditUsdPerMonth).toBeCloseTo(43.33, 1);
	});

	it("sets aside plans it can't size and plans missing a model", () => {
		const unknown = plan("unknown", { families: [opus, fable] });
		const result = ranked(
			recommend([pro, unknown, max], apiUsd(100, [opus, fable])),
		);
		expect(result.fits.map((f) => f.plan.id)).toEqual(["max"]);
		expect(result.unsized.map((p) => p.id)).toEqual(["unknown"]);
		expect(result.gaps).toMatchObject([
			{ plan: { id: "pro" }, family: fable, gap: "model" },
		]);
	});

	it("gives the same answer for tasks and their API-priced dollars", () => {
		// 100 Opus tasks at $2 and 100 Sonnet tasks at $1.
		const byTasks = ranked(recommend([pro, max], tasks(200, [opus, sonnet])));
		const byUsd = ranked(recommend([pro, max], apiUsd(300, [opus, sonnet])));
		expect(byTasks.priced).toEqual([
			{ family: opus, effort: "high" },
			{ family: sonnet, effort: "high" },
		]);
		expect(byUsd.priced).toEqual([]);
		expect({ ...byTasks, priced: [] }).toEqual(byUsd);
	});
});

describe("recommendPlans efforts a plan or benchmark lacks", () => {
	it("says when a plan doesn't serve a model at the effort", () => {
		const capped = plan("capped", {
			reportedCap: reported({ [opus]: 300 }),
			maxEffortByFamily: { [opus]: "medium" },
		});
		const result = ranked(recommend([capped], tasks(10, [opus])));
		expect(result.gaps).toMatchObject([{ family: opus, gap: "effort" }]);
	});

	it("names a model a plan lacks before one it only serves at other efforts", () => {
		const capped = plan("capped", {
			reportedCap: reported({ [opus]: 300 }),
			maxEffortByFamily: { [opus]: "medium" },
		});
		const result = ranked(recommend([capped], tasks(10, [opus, sonnet])));
		expect(result.gaps).toMatchObject([{ family: sonnet, gap: "model" }]);
	});

	it("won't guess a cost for a model the benchmark didn't run at the effort", () => {
		expect(recommend([pro], tasks(10, [opus], "max"))).toEqual({
			kind: "unpriced",
			families: [{ family: opus, lacks: "effort" }],
			priced: [],
			workingEfforts: ["high"],
		});
	});
});

// Opus costs $2 a task; $10 a month is $2.31 of API usage a week, $40 is $9.23.
function quote(week: number) {
	const result = ranked(recommend([small, big], apiUsd(week, [opus])));
	return { result, at: (result.breakEvenScale ?? 0) * week };
}

describe("recommendPlans where a plan starts to pay off", () => {
	it("quotes the next plan that pays off, not the last", () => {
		const { result, at } = quote(1);
		expect(result.apiCheaper).toBe(true);
		expect(at).toBeCloseTo(2.31, 2);
	});

	it("quotes the dear plan once the cheap one has run out", () => {
		const { result, at } = quote(7);
		expect(result.fits.map((f) => f.plan.id)).toEqual(["big"]);
		expect(result.apiCheaper).toBe(true);
		expect(at).toBeCloseTo(9.23, 2);
	});

	it("quotes where the cheap plan's lead begins, not the dear plan's", () => {
		const { result, at } = quote(4);
		expect(result.fits[0].plan.id).toBe("small");
		expect(result.apiCheaper).toBe(false);
		expect(at).toBeCloseTo(2.31, 2);
	});

	it("follows a run of plans that hand over to each other", () => {
		// Pro's $4.62 a week starts inside the small plan's $2.31 to $6 run.
		const result = ranked(recommend([small, pro, big], apiUsd(10, [opus])));
		expect(result.apiCheaper).toBe(false);
		expect((result.breakEvenScale ?? 0) * 10).toBeCloseTo(2.31, 2);
	});
});

describe("recommendPlans without a break-even", () => {
	it("quotes nothing when no plan fits the week", () => {
		const result = ranked(recommend([small, big], apiUsd(5000, [opus])));
		expect(result.fits).toEqual([]);
		expect(result.breakEvenScale).toBeNull();
	});

	it("quotes nothing when no plan ever pays off", () => {
		// $10 a month for $1 a week: its cap runs out before its price pays off.
		const thin = plan("thin", {
			monthlyPriceUsd: 10,
			reportedCap: reported({ [opus]: 1 }),
		});
		const result = ranked(recommend([thin], apiUsd(0.5, [opus])));
		expect(result.apiCheaper).toBe(true);
		expect(result.breakEvenScale).toBeNull();
	});

	it("quotes nothing for a tiny week whose plan's cap runs out before its price pays off", () => {
		// The cap ends at 1e13 times this week, past 2^40 but short of the
		// 2.3e13 where $10 a month pays off.
		const thin = plan("thin", {
			monthlyPriceUsd: 10,
			reportedCap: reported({ [opus]: 1 }),
		});
		const result = ranked(recommend([thin], apiUsd(1e-13, [opus])));
		expect(result.apiCheaper).toBe(true);
		expect(result.breakEvenScale).toBeNull();
	});

	it("still quotes a tiny week's crossing when the cap outlasts it", () => {
		const result = ranked(recommend([pro], apiUsd(1e-13, [opus])));
		// $20 a month is $4.62 a week of API usage, 4.6e13 times this week.
		expect(result.breakEvenScale).toBeCloseTo(4.615e13, -11);
	});
});

it("fails with EmptyWorkload for a chosen week with no models", () => {
	const result = Effect.runSync(
		Effect.flip(
			recommendPlans({
				plans: [],
				points: POINTS,
				workload: {
					models: { kind: "chosen", weights: [] },
					usage: { unit: "apiUsd", apiUsdPerWeek: 50 },
					monthlyBudgetUsd: null,
				},
			}),
		),
	);
	expect(result).toMatchObject({ _tag: "EmptyWorkload" });
});

describe("a model with no named efforts", () => {
	it.each(["low", "high", "max", "none"] as const)(
		"prices tasks at its one setting when asked for %s",
		(effort) => {
			const step = familyId("step-5");
			const go = plan("go", {
				families: [step],
				reportedCap: reported({ [step]: 300 }),
			});
			const setting = point(step, 3, "default");
			const result = ranked(
				recommend([go], tasks(10, [step], effort), [setting]),
			);
			expect(result.fits[0].weeks).toBeCloseTo(10);
		},
	);
});
