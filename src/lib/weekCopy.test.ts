import { describe, expect, it } from "vite-plus/test";
import type { Plan } from "#/domain/model";
import {
	big,
	fable,
	max,
	opus,
	plan,
	point,
	POINTS,
	pro,
	ranked,
	recommend,
	reported,
	small,
	sonnet,
} from "#/domain/recommend-test-fixtures";
import { type FitSearch, fitInputs, fitWorkload } from "./fit";
import { formatShare, showInChartsLabel } from "./weekCopy";
import { said } from "./weekCopyFixtures";

/** A week of Opus unless it names other models, and what the page says of it
 * when these are all the plans there are. */
function answer(fit: FitSearch, plans = [pro, max]) {
	const inputs = fitInputs({ models: [opus], ...fit });
	const result = ranked(recommend(plans, fitWorkload(inputs)));
	return { inputs, result, ...said(result, inputs) };
}

describe("the answer when a plan covers the week", () => {
	it("is the cheapest one, with what it leaves", () => {
		expect(answer({ amount: 200 })).toMatchObject({
			headline: "pro covers it for $20 a month, with about 33% to spare.",
			note: "Paying per token would cost $867 a month. It would cost less if your week fell to $4.61.",
		});
	});

	it.each([50, 1])("names it over a $%s budget no plan is within", (budget) => {
		expect(answer({ amount: 500, budget }).headline).toBe(
			`max covers it for $100 a month, with about 67% to spare. No plan within your $${budget} budget does.`,
		);
	});

	it("keeps the cents that put it over the budget", () => {
		const nearly = plan("nearly", {
			monthlyPriceUsd: 199.99,
			reportedCap: reported({ [opus]: 900 }),
		});
		expect(answer({ amount: 500, budget: 199.5 }, [nearly]).headline).toBe(
			"nearly covers it for $199.99 a month, with about 44% to spare. No plan within your $199.50 budget does.",
		);
	});
});

describe("the answer when a week is too big for every plan", () => {
	it("names the one that gets furthest, how far, and the rest's price", () => {
		// Max's $1,500 a week and $23 of credit are 30% of $5,000.
		expect(answer({ amount: 5000 })).toMatchObject({
			headline:
				"max gets furthest, for $100\u00A0a\u00A0month, and still runs out around Wednesday.",
			note: "It covers about 30% of the week. The rest would cost about $15,067 a month at API prices, and the whole week $21,667.",
		});
	});

	it("names the one that does on the budget", () => {
		expect(answer({ amount: 5000, budget: 20 })).toMatchObject({
			headline:
				"pro gets furthest on your $20 budget, for $20\u00A0a\u00A0month, and still runs out around Monday.",
			note: "It covers about 6% of the week. The rest would cost about $20,367 a month at API prices, and the whole week $21,667.",
		});
	});

	it("explains the star on that plan's price", () => {
		const secondhand = { ...pro, confidence: "secondary" as const };
		const { headline, note } = answer({ amount: 5000 }, [secondhand]);
		expect(headline).toContain("for $20*\u00A0a\u00A0month");
		expect(note).toContain("*");
	});
});

describe("the answer when no plan can be weighed", () => {
	it("says none includes the week's models", () => {
		expect(answer({ models: [fable] }, [pro]).headline).toBe(
			"No plan we can size includes Fable 5.2.",
		);
		const huge = { models: [fable, opus], amount: 50_000 };
		expect(answer({ ...huge, budget: 20 }).headline).toBe(
			"No plan within your $20 budget includes these models.",
		);
	});

	it("says none runs them at the effort when that is what is missing", () => {
		const capped = { ...pro, maxEffortByFamily: { [opus]: "medium" as const } };
		const week = { unit: "tasks", amount: 10 } as const;
		expect(answer(week, [capped]).headline).toBe(
			"No plan we can size runs Opus 5.5 at high effort.",
		);
		expect(answer({ ...week, models: [opus, sonnet] }, [capped]).headline).toBe(
			"No plan we can size runs these models at high effort.",
		);
	});
});

describe("the answer when paying per token is cheaper", () => {
	it("says so when it fits a budget no plan does", () => {
		const { result, headline } = answer({ amount: 0.9, budget: 4 });
		expect(result.fits).toEqual([]);
		expect(headline).toBe(
			"Pay per token costs $3.90 a month, less than any plan that covers it. That is within your $4 budget.",
		);
	});

	it("says so when it still tops the budget", () => {
		expect(answer({ amount: 1, budget: 4 }).headline).toBe(
			"Pay per token costs $4.33 a month, less than any plan that covers it. That is still over your $4 budget.",
		);
	});

	it("keeps the cents of the plan it is compared against", () => {
		const dear = { ...pro, monthlyPriceUsd: 199.99 };
		expect(answer({ amount: 1 }, [dear])).toMatchObject({
			headline:
				"Pay per token costs $4.33 a month, less than any plan that covers it. The cheapest, pro, is $199.99.",
			note: "A plan starts to pay off above $46.15 a week.",
		});
	});
});

// Opus costs $2 a task here. The small plan pays off from $2.31 a week and runs
// out at $6; the big one pays off from $9.23.
const LADDER = [small, big];

/** That many tasks a week, with those two plans to choose from. */
function counted(amount: number) {
	return answer({ unit: "tasks", amount }, LADDER);
}

/** Whether a plan covers that week for no more than paying per token. */
function planWinsAt(amount: number) {
	const { result } = counted(amount);
	return result.fits.length > 0 && !result.apiCheaper;
}

/** The week at which the page says the cheaper side changes. */
function crossing(amount: number) {
	const { breakEvenScale } = counted(amount).result;
	if (breakEvenScale === null) throw new Error("no crossing");
	return breakEvenScale * amount;
}

describe("the quoted crossing", () => {
	it.each([
		["a light week, to where the first plan pays off", 1, 1.15],
		["a week the small plan covers, from there", 2.5, 1.15],
		["a week too big for it, to where the big plan does", 4, 4.62],
		["a week the big plan covers, from there", 20, 4.62],
	])("is the nearest one: %s", (_, amount, expected) => {
		expect(crossing(amount)).toBeCloseTo(expected, 2);
	});

	it.each([1, 2.5, 4, 20])(
		"is where the cheaper side changes, and nowhere before it: %s tasks",
		(amount) => {
			const now = planWinsAt(amount);
			const at = crossing(amount);
			const before = [0, 0.1, 0.5, 0.9].map((part) =>
				planWinsAt(amount + (at - amount) * part),
			);
			expect(before).toEqual(before.map(() => now));
			expect(planWinsAt(at * (now ? 0.999 : 1.001))).toBe(!now);
		},
	);

	it("agrees with the answer above it", () => {
		const [light, heavy] = [counted(4), counted(20)];
		expect(light.headline).toMatch(/^Pay per token costs /);
		expect(light.note).toBe(
			"The next plan starts to pay off above 4.6 Intelligence Index tasks a week.",
		);
		expect(heavy.headline).toMatch(/^big covers it for \$40 a month/);
		expect(heavy.note).toBe(
			"Paying per token would cost $173 a month. It would cost less if your week fell to 4.6 Intelligence Index tasks.",
		);
	});
});

describe("a week with reasoning off", () => {
	const inputs = fitInputs({
		models: [opus],
		unit: "tasks",
		amount: 10,
		effort: "none",
	});

	it("won't price a model the benchmark only ran with it on", () => {
		expect(said(recommend([pro], fitWorkload(inputs)), inputs)).toEqual({
			headline:
				"No price for this week, because Intelligence Index has no non-reasoning cost for Opus 5.5. Try another effort or benchmark, or set the week at API prices.",
			note: null,
		});
	});

	it("is priced at what the benchmark's run without it cost", () => {
		const off = { ...point(opus, 0.5), effort: "none" as const };
		const result = recommend([pro], fitWorkload(inputs), [...POINTS, off]);
		// Ten tasks a week at $0.50, over 52/12 weeks a month.
		expect(ranked(result).apiUsdPerMonth).toBeCloseTo(21.67, 2);
	});
});

/** The action's name when these plans of `fitCount` that fit go in the charts. */
function chartAction(plans: readonly Plan[], fitCount: number, shown = false) {
	const pick = {
		plans: plans.map(({ id }) => id),
		fitCount,
		families: [opus],
		keepsOthers: false,
		effort: null,
	};
	return showInChartsLabel(pick, shown);
}

describe("the action that charts the plans that cover the week", () => {
	it("says how many go in, and that they are the cheapest of more", () => {
		expect(chartAction([pro, big, max], 4)).toBe(
			"Chart the 3 cheapest that cover the week",
		);
		expect(chartAction([pro, max], 2)).toBe(
			"Chart the 2 plans that cover the week",
		);
		expect(chartAction([max], 1)).toBe("Chart the plan that covers the week");
	});

	it("only leads to the charts once they show them", () => {
		expect(chartAction([pro, max], 2, true)).toBe("See them in the charts");
		expect(chartAction([max], 1, true)).toBe("See it in the charts");
	});
});

describe("formatShare", () => {
	it("never calls a partial share 0% or 100%", () => {
		expect(formatShare(49.75 / 50)).toBe(">99%");
		expect(formatShare(0.25 / 50)).toBe("1%");
		expect(formatShare(0.0008)).toBe("<1%");
		expect(formatShare(1)).toBe("100%");
		expect(formatShare(0)).toBe("0%");
		expect(formatShare(0.4)).toBe("40%");
	});
});

function advisedIn(note: string | null) {
	return Number(/fell to \$?(\d+(?:\.\d+)?)/.exec(note ?? "")?.[1]);
}

describe("the advised week", () => {
	it.each([
		["dollars", { amount: 200 }, [pro, max]],
		["tasks", { unit: "tasks", amount: 20 }, LADDER],
		[
			"a tie that prints exactly",
			{ amount: 200 },
			[{ ...pro, monthlyPriceUsd: 52 }],
		],
	] as const)("is cheaper paid per token: %s", (_, fit, plans) => {
		const amount = advisedIn(answer(fit, [...plans]).note);
		expect(amount).toBeGreaterThan(0);
		expect(answer({ ...fit, amount }, [...plans]).result.apiCheaper).toBe(true);
	});
});

describe("where no plan wins on a smaller week", () => {
	it("speaks of a plan, not the next one", () => {
		expect(counted(1).note).toBe(
			"A plan starts to pay off above 1.2 Intelligence Index tasks a week.",
		);
	});
});

it("explains the star on a price only the strip shows", () => {
	const secondhand = { ...max, confidence: "secondary" as const };
	expect(answer({ amount: 200, budget: 30 }, [pro, secondhand]).note).toContain(
		"*",
	);
});

it("names the x-high effort in words when it has no price", () => {
	const inputs = fitInputs({
		models: [opus],
		unit: "tasks",
		amount: 10,
		effort: "xhigh",
	});
	expect(
		said(recommend([pro], fitWorkload(inputs)), inputs).headline,
	).toContain("no x-high-effort cost");
});
