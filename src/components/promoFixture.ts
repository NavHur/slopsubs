// Gives every Claude plan a 2× promo, whatever the live data says. Import it
// first, in its own block: lib modules read the plans as they load.
import { plans } from "#/data";

export const TEST_PROMO = {
	summary: "Double test usage",
	endsOn: "2027-01-03",
	url: "https://example.com/promo",
	usageFactor: 2,
};

/** A plan the fixture promotes. */
export const PROMOTED_PLAN_ID = "claude-max-20x";

for (const plan of plans) {
	const promoted = plan.lab === "anthropic" ? plan.families : [];
	Object.assign(plan, {
		promotionByFamily: Object.fromEntries(
			promoted.map((family) => [family, TEST_PROMO]),
		),
	});
}
