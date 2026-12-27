import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import type { Plan } from "#/domain/model";
import { recommendPlans, type Workload } from "#/domain/recommend";
import {
	apiUsd,
	fable,
	max,
	opus,
	plan,
	POINTS,
	pro,
	ranked,
	recommend,
	reported,
	tasks,
} from "#/domain/recommend-test-fixtures";
import { familyId } from "#/domain/test-ids";
import { planValue } from "#/domain/value";
import { familyName } from "./families";
import { fitInputs, fitWorkload, planValues } from "./fit";
import { ownPlanAdvice } from "./ownPlan";

/** What the page says to someone who pays for `own`, out of these plans. */
function advice(own: Plan, workload: Workload, others = [pro, max]): string {
	const plans = [...new Set([...others, own])];
	const { call, reason } = ownPlanAdvice({
		own: planValue(own, []),
		points: POINTS,
		workload,
		result: ranked(recommend(plans, workload)),
	});
	return call ? `${call} ${reason}` : reason;
}

/** What the site answers a week of `amount` dollars with, and what it says to
 * whoever pays for each of its plans. */
function siteAdvice(amount: number) {
	const { models: points } = leaderboards.intelligence;
	const plans = planValues(true);
	const workload = fitWorkload(fitInputs({ any: true, amount }));
	const result = ranked(
		Effect.runSync(recommendPlans({ plans, points, workload })),
	);
	const fit = result.fits.at(0)?.plan.label ?? "Nothing";
	return {
		answer: result.apiCheaper ? "Paying per token" : fit,
		owners: plans.map((own) => ({
			label: own.plan.label,
			told: ownPlanAdvice({ own, points, workload, result }),
		})),
	};
}

describe("a plan that holds the week", () => {
	it("is kept when nothing cheaper does", () => {
		expect(advice(pro, apiUsd(250, [opus]))).toBe(
			"Keep it. Nothing cheaper holds your week.",
		);
	});

	it("is kept with a word on a cheaper plan that can't be sized", () => {
		const week = apiUsd(250, [opus]);
		const unsized = plan("unsized", { monthlyPriceUsd: 8 });
		const narrowed =
			"Keep it. Nothing cheaper that we can size holds your week.";
		expect(advice(pro, week, [unsized])).toBe(narrowed);
		const tight = { ...week, monthlyBudgetUsd: 5 };
		expect(advice(pro, tight, [unsized])).toBe(narrowed);
		const dearer = { ...unsized, monthlyPriceUsd: 80 };
		expect(advice(pro, week, [dearer])).toBe(
			"Keep it. Nothing cheaper holds your week.",
		);
	});

	it("gives way to a cheaper plan that does", () => {
		expect(advice(max, apiUsd(250, [opus]))).toBe(
			"Switch. pro holds your week too, for $80 a month less.",
		);
	});

	it("gives way to paying per token when that costs less", () => {
		expect(advice(pro, apiUsd(2, [opus]))).toBe(
			"Switch. Paying per token covers your week too, for $11.33 a month less.",
		);
	});

	it("is kept when paying per token would save less than a cent", () => {
		// $19.998 a month of work, against $20 for the plan.
		expect(advice(pro, apiUsd(4.615, [opus]))).toBe(
			"Keep it. Paying per token would save you less than a cent a month.",
		);
	});

	it("is judged alike on any budget", () => {
		const week = { ...apiUsd(250, [opus]), monthlyBudgetUsd: 10 };
		expect(advice(pro, week)).toBe("Keep it. Nothing cheaper holds your week.");
		expect(advice(max, week)).toContain("Switch. pro holds your week too");
	});
});

describe("a plan that is too small for the week", () => {
	it("gives way to the cheapest that holds it", () => {
		expect(advice(pro, apiUsd(1000, [opus]))).toBe(
			"Switch. max holds your week, for $80 a month more.",
		);
	});

	it("gives way to a larger one at the same price", () => {
		const twin = plan("twin", { reportedCap: reported({ [opus]: 2000 }) });
		expect(advice(pro, apiUsd(1000, [opus]), [twin, max])).toBe(
			"Switch. twin holds your week, at the same price.",
		);
	});

	it("is kept when no plan holds it and none comes closer", () => {
		expect(advice(max, apiUsd(5000, [opus]))).toBe(
			"Keep it. No plan holds this week, and yours comes closest.",
		);
	});

	it("isn't judged when no plan holds the week but another comes closer", () => {
		expect(advice(pro, apiUsd(5000, [opus]))).toBe(
			"No plan holds this week. max comes closest.",
		);
	});

	it("is weighed against the plans on the same budget when none holds it", () => {
		const week = { ...apiUsd(5000, [opus]), monthlyBudgetUsd: 20 };
		expect(advice(pro, week)).toBe(
			"Keep it. No plan holds this week, and yours comes closest on your $20 budget.",
		);
		expect(advice(max, week)).toBe(
			"No plan holds this week, and yours is over your $20 budget.",
		);
	});

	it("isn't called closest of all while some plan's cap isn't known", () => {
		expect(advice(max, apiUsd(5000, [opus]), [pro, plan("unsized", {})])).toBe(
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
		expect(advice(five, apiUsd(1000, [opus]), [twin])).toBe(
			"Switch. cheaper holds your week too, for $0.01 a month less.",
		);
	});

	it("keeps its cents from $100 up", () => {
		const own = plan("dear", { monthlyPriceUsd: 200, reportedCap: caps });
		const twin = { ...five, monthlyPriceUsd: 3.9 };
		expect(advice(own, apiUsd(1000, [opus]), [twin])).toBe(
			"Switch. five holds your week too, for $196.10 a month less.",
		);
	});
});

describe("a plan that can't be weighed", () => {
	it("gives way when it doesn't run the week's model", () => {
		expect(advice(pro, apiUsd(100, [fable]))).toBe(
			`Switch. It doesn't run ${familyName(fable)}. max holds your week, for $80 a month more.`,
		);
	});

	it("gives way when it doesn't run the model at the week's effort", () => {
		const slow = plan("slow", {
			reportedCap: reported({ [opus]: 300 }),
			maxEffortByFamily: { [opus]: "medium" },
		});
		expect(advice(slow, tasks(100, [opus]))).toBe(
			`Switch. It doesn't run ${familyName(opus)} at this effort. pro holds your week, at the same price.`,
		);
	});

	it("gives way when it runs none of the flagships the week has a price for", () => {
		const other = familyId("unpriced");
		const own = plan("own", { families: [other] });
		const models = { kind: "any" as const, families: [opus, other] };
		expect(advice(own, { ...tasks(100, []), models })).toBe(
			`Switch. It doesn't run ${familyName(opus)} at this effort. pro holds your week, at the same price.`,
		);
		const flagship = { kind: "any" as const, families: [opus] };
		expect(advice(own, { ...apiUsd(100, []), models: flagship })).toBe(
			"Switch. It doesn't run a flagship model. pro holds your week, at the same price.",
		);
	});

	it("says only what it lacks when nothing holds the week", () => {
		expect(advice(pro, apiUsd(5000, [fable]))).toBe(
			`It doesn't run ${familyName(fable)}.`,
		);
	});

	it("isn't judged while its cap isn't known", () => {
		expect(advice(plan("unsized", {}), apiUsd(250, [opus]))).toBe(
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
