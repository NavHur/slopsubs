import { Effect } from "effect";
import { expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import { type RankedRecommendation, recommendPlans } from "#/domain/recommend";
import { fitInputs, fitWorkload, planValues } from "./fit";
import { said } from "./weekCopyFixtures";

/** A week no plan within its budget covers, where paying per token wins. */
const inputs = fitInputs({ unit: "apiUsd", amount: 0.9, budget: 4 });

/** What the page says of that week with some of its figures changed. */
function headline(figures: Partial<RankedRecommendation>) {
	const result = Effect.runSync(
		recommendPlans({
			plans: planValues(false),
			points: leaderboards.intelligence.models,
			workload: fitWorkload(inputs),
		}),
	);
	if (result.kind !== "ranked") throw new Error(`unexpected ${result.kind}`);
	return said({ ...result, ...figures }, inputs).headline;
}

it.each([
	[3.9, 199.5, "$3.9", "within your $199.5"],
	[199.55, 199.7, "$199.55", "within your $199.7"],
	[199.33, 199.2, "$199.33", "still over your $199.2"],
	[199.55, 250.5, "$200", "within your $250.5"],
	[199.334, 199.33, "$199.334", "still over your $199.33"],
	[1199.33004, 1199.33, "$1,199.33004", "still over your $1,199.33"],
	[19.996, 19.99, "$20", "still over your $19.99"],
])(
	"puts a $%s per-token cost on its side of a $%s budget",
	(apiUsdPerMonth, monthlyBudgetUsd, cost, side) => {
		expect(headline({ apiUsdPerMonth, monthlyBudgetUsd })).toBe(
			`Pay per token costs about ${cost} a month, less than any plan that covers it. That is ${side} budget.`,
		);
	},
);

it.each([
	[199.55, 199.99, "$199.55"],
	[199.986, 199.99, "$199.986"],
	[19.996, 20, "$19.996"],
	[150.4, 199.99, "$150"],
])(
	"keeps a $%s per-token cost under the $%s plan it beats",
	(apiUsdPerMonth, monthlyPriceUsd, cost) => {
		const [value] = planValues(false);
		const plan = { ...value.plan, monthlyPriceUsd };
		const fit = {
			...value,
			plan,
			families: [],
			basis: "measured" as const,
			kind: "fits" as const,
			weeks: 2,
			capUse: 0.5,
			creditUsdPerMonth: 0,
		};
		expect(headline({ apiUsdPerMonth, fits: [fit] })).toBe(
			`Pay per token costs about ${cost} a month, less than any plan that covers it. The cheapest, ${plan.label}, is $${monthlyPriceUsd}.`,
		);
	},
);
