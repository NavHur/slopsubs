import { Effect } from "effect";
import { expect, it } from "vite-plus/test";
import { leaderboards } from "#/data";
import { recommendPlans } from "#/domain/recommend";
import { fitInputs, fitWorkload, planValues } from "./fit";
import { verdictHeadline } from "./fitCopy";

/** A week no plan within its budget covers, where paying per token wins. */
function perToken() {
	const result = Effect.runSync(
		recommendPlans({
			plans: planValues(false),
			points: leaderboards.intelligence.models,
			workload: fitWorkload(
				fitInputs({ unit: "apiUsd", amount: 0.9, budget: 4 }),
			),
		}),
	);
	if (result.kind !== "ranked") throw new Error(`unexpected ${result.kind}`);
	return result;
}

it.each([
	[3.9, 199.5, "about $3.90 a month, within your $199.50 budget."],
	[199.55, 199.7, "about $199.55 a month, within your $199.70 budget."],
	[199.33, 199.2, "about $199.33 a month, though that is over your $199.20"],
	[199.55, 250.5, "about $200 a month, within your $250.50 budget."],
	[199.334, 199.33, "about $199.334 a month, though that is over your $199.33"],
	[1199.33004, 1199.33, "about $1,199.33004 a month, though that is over"],
	[19.996, 19.99, "about $20 a month, though that is over your $19.99"],
])(
	"puts a $%s per-token cost on its side of a $%s budget",
	(apiUsdPerMonth, monthlyBudgetUsd, expected) => {
		const result = { ...perToken(), apiUsdPerMonth, monthlyBudgetUsd };
		expect(verdictHeadline(result)).toContain(expected);
	},
);

it.each([
	[199.55, 199.99, "about $199.55 a month, against $199.99 for"],
	[199.986, 199.99, "about $199.986 a month, against $199.99 for"],
	[19.996, 20, "about $19.996 a month, against $20 for"],
	[150.4, 199.99, "about $150 a month, against $199.99 for"],
])(
	"keeps a $%s per-token cost under the $%s plan it beats",
	(apiUsdPerMonth, monthlyPriceUsd, expected) => {
		const week = perToken();
		const [value] = planValues(false);
		const fit = {
			...value,
			plan: { ...value.plan, monthlyPriceUsd },
			families: [],
			basis: "measured" as const,
			kind: "fits" as const,
			weeks: 2,
			capUse: 0.5,
			creditUsdPerMonth: 0,
		};
		const result = { ...week, apiUsdPerMonth, fits: [fit] };
		expect(verdictHeadline(result)).toContain(expected);
	},
);
