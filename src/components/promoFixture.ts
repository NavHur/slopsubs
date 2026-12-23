import * as Struct from "effect/Struct";
import { plans } from "#/data";
import type { Plan } from "#/domain/model";
import { plansPriced } from "#/lib/promos";

export const TEST_PROMO = {
	summary: "Double test usage",
	endsOn: "2027-01-03",
	url: "https://example.com/promo",
	usageFactor: 2,
};

/** A plan the fixture promotes. */
export const PROMOTED_PLAN_ID = "claude-max-20x";

/** Only Claude plans receive the fixture promotion. */
export const promotedPlans: Plan[] = plans.map((plan) => {
	const families = plan.lab === "anthropic" ? plan.families : [];
	return Struct.assign(plan, {
		promotionByFamily: Object.fromEntries(
			families.map((family) => [family, TEST_PROMO]),
		),
	});
});

export function fixturePlans(promos: boolean) {
	return promos ? promotedPlans : plansPriced(false);
}
