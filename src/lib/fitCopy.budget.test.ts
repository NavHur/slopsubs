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
	[3.9, 199.5, "about $3.9 a month, within your $199.5 budget."],
	[199.55, 199.7, "about $199.55 a month, within your $199.7 budget."],
	[199.33, 199.2, "about $199.33 a month, though that is over your $199.2"],
	[199.55, 250.5, "about $200 a month, within your $250.5 budget."],
])(
	"puts a $%s per-token cost on its side of a $%s budget",
	(apiUsdPerMonth, monthlyBudgetUsd, expected) => {
		const result = { ...perToken(), apiUsdPerMonth, monthlyBudgetUsd };
		expect(verdictHeadline(result)).toContain(expected);
	},
);
