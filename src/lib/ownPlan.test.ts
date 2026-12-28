import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import type { Plan } from "#/domain/model";
import { recommendPlans } from "#/domain/recommend";
import {
	fable,
	max,
	opus,
	plan,
	POINTS,
	pro,
	ranked,
	recommend,
	reported,
	sonnet,
} from "#/domain/recommend-test-fixtures";
import { familyId } from "#/domain/test-ids";
import { planValue } from "#/domain/value";
import { familyName } from "./families";
import { fitInputs, type FitSearch, fitWorkload, planValues } from "./fit";
import { ownPlanAdvice } from "./ownPlan";

/** What the page says to someone who pays for `own`, out of these plans, for a
 * week of Opus unless it names other models. */
function advice(own: Plan, fit: FitSearch, others = [pro, max]): string {
	const plans = [...new Set([...others, own])];
	const inputs = fitInputs({ among: [opus], ...fit });
	const { call, reason } = ownPlanAdvice({
		own: planValue(own, []),
		points: POINTS,
		inputs,
		result: ranked(recommend(plans, fitWorkload(inputs))),
	});
	return call ? `${call} ${reason}` : reason;
}

/** What the site answers a week of `amount` dollars with, and what it says to
 * whoever pays for each of its plans. */
function siteAdvice(amount: number) {
	const { models: points } = leaderboards.intelligence;
	const plans = planValues(true);
	const inputs = fitInputs({ any: true, amount });
	const workload = fitWorkload(inputs);
	const result = ranked(
		Effect.runSync(recommendPlans({ plans, points, workload })),
	);
	const fit = result.fits.at(0)?.plan.label ?? "Nothing";
	return {
		answer: result.apiCheaper ? "Paying per token" : fit,
		owners: plans.map((own) => ({
			label: own.plan.label,
			told: ownPlanAdvice({ own, points, inputs, result }),
		})),
	};
}

describe("a plan that holds the week", () => {
	it("is kept when nothing cheaper does", () => {
		expect(advice(pro, { amount: 250 })).toBe(
			"Keep it. Nothing cheaper holds your week.",
		);
	});

	it("is kept with a word on a cheaper plan that can't be sized", () => {
		const week = { amount: 250 };
		const unsized = plan("unsized", { monthlyPriceUsd: 8 });
		const narrowed =
			"Keep it. Nothing cheaper that we can size holds your week.";
		expect(advice(pro, week, [unsized])).toBe(narrowed);
		const tight = { ...week, budget: 5 };
		expect(advice(pro, tight, [unsized])).toBe(narrowed);
		const dearer = { ...unsized, monthlyPriceUsd: 80 };
		expect(advice(pro, week, [dearer])).toBe(
			"Keep it. Nothing cheaper holds your week.",
		);
	});

	it("gives way to a cheaper plan that does", () => {
		expect(advice(max, { amount: 250 })).toBe(
			"Switch. pro holds your week too, for $80 a month less.",
		);
	});

	it("gives way to paying per token when that costs less", () => {
		expect(advice(pro, { amount: 2 })).toBe(
			"Switch. Paying per token covers your week too, for $11.33 a month less.",
		);
	});

	it("is kept when paying per token would save less than a cent", () => {
		// $19.998 a month of work, against $20 for the plan.
		expect(advice(pro, { amount: 4.615 })).toBe(
			"Keep it. Paying per token would save you less than a cent a month.",
		);
	});

	it("is judged alike on any budget", () => {
		const week = { amount: 250, budget: 10 };
		expect(advice(pro, week)).toBe("Keep it. Nothing cheaper holds your week.");
		expect(advice(max, week)).toContain("Switch. pro holds your week too");
	});
});

describe("a plan that is too small for the week", () => {
	it("gives way to the cheapest that holds it", () => {
		expect(advice(pro, { amount: 1000 })).toBe(
			"Switch. max holds your week, for $80 a month more.",
		);
	});

	it("gives way to a larger one at the same price", () => {
		const twin = plan("twin", { reportedCap: reported({ [opus]: 2000 }) });
		expect(advice(pro, { amount: 1000 }, [twin, max])).toBe(
			"Switch. twin holds your week, at the same price.",
		);
	});

	it("is kept when no plan holds it and none comes closer", () => {
		expect(advice(max, { amount: 5000 })).toBe(
			"Keep it. No plan holds this week, and yours comes closest.",
		);
	});

	it("isn't judged when no plan holds the week but another comes closer", () => {
		expect(advice(pro, { amount: 5000 })).toBe(
			"No plan holds this week. max comes closest.",
		);
	});

	it("is weighed against the plans on the same budget when none holds it", () => {
		const week = { amount: 5000, budget: 20 };
		expect(advice(pro, week)).toBe(
			"Keep it. No plan holds this week, and yours comes closest on your $20 budget.",
		);
		expect(advice(max, week)).toBe(
			"No plan holds this week, and yours is over your $20 budget.",
		);
	});

	it("isn't called closest of all while some plan's cap isn't known", () => {
		expect(advice(max, { amount: 5000 }, [pro, plan("unsized", {})])).toBe(
			"Keep it. No plan we can size holds this week, and yours comes closest.",
		);
	});
});

describe("the difference in price", () => {
	const caps = reported({ [opus]: 2000 });
	const five = plan("five", { monthlyPriceUsd: 5, reportedCap: caps });
	const cheaper = { ...five, ...plan("cheaper", { monthlyPriceUsd: 4.99 }) };

	it("is told when it is a whole cent", () => {
		const twin = { ...cheaper, reportedCap: caps };
		expect(advice(five, { amount: 1000 }, [twin])).toBe(
			"Switch. cheaper holds your week too, for $0.01 a month less.",
		);
	});

	it("keeps its cents from $100 up", () => {
		const own = plan("dear", { monthlyPriceUsd: 200, reportedCap: caps });
		const twin = { ...five, monthlyPriceUsd: 3.9 };
		expect(advice(own, { amount: 1000 }, [twin])).toBe(
			"Switch. five holds your week too, for $196.10 a month less.",
		);
	});
});

describe("a plan that can't be weighed", () => {
	it("gives way when it doesn't run the week's model", () => {
		expect(advice(pro, { among: [fable], amount: 100 })).toBe(
			`Switch. It doesn't run ${familyName(fable)}. max holds your week, for $80 a month more.`,
		);
	});

	it("gives way when it doesn't run the model at the week's effort", () => {
		const slow = plan("slow", {
			reportedCap: reported({ [opus]: 300 }),
			maxEffortByFamily: { [opus]: "medium" },
		});
		expect(advice(slow, { unit: "tasks", amount: 100 })).toBe(
			`Switch. It doesn't run ${familyName(opus)} at this effort. pro holds your week, at the same price.`,
		);
	});

	it("isn't judged when the model it runs has no cost", () => {
		const other = familyId("unpriced");
		const own = plan("own", { families: [other] });
		const week = { among: [opus, other], amount: 100 };
		expect(advice(own, { ...week, unit: "tasks" })).toBe(
			`${familyName(other)} has no cost on this benchmark, so we can't say whether it holds your week.`,
		);
	});

	it("gives way when it runs none of several models", () => {
		const own = plan("own", { families: [sonnet] });
		expect(advice(own, { among: [opus, fable], amount: 100 })).toBe(
			"Switch. It doesn't run any of your models. pro holds your week, at the same price.",
		);
	});

	it("says only what it lacks when nothing holds the week", () => {
		expect(advice(pro, { among: [fable], amount: 5000 })).toBe(
			`It doesn't run ${familyName(fable)}.`,
		);
	});

	it("isn't judged while its cap isn't known", () => {
		expect(advice(plan("unsized", {}), { amount: 250 })).toBe(
			"Its weekly cap isn't known yet, so we can't say whether it holds your week.",
		);
	});
});

describe("the site's own plans", () => {
	it.each([1, 25, 250, 2500, 25_000])(
		"are only given up for the answer to the week, at $%d of work",
		(amount) => {
			const { answer, owners } = siteAdvice(amount);
			const switching = owners.filter(({ told }) => told.call === "Switch.");
			expect(switching.map(({ label }) => label)).not.toContain(answer);
			const reasons = switching.map(({ told }) => told.reason);
			expect(reasons.filter((reason) => !reason.includes(answer))).toEqual([]);
		},
	);

	it("are kept by whoever pays for the answer", () => {
		const { answer, owners } = siteAdvice(250);
		const own = owners.find(({ label }) => label === answer);
		expect(own?.told.call).toBe("Keep it.");
	});
});
