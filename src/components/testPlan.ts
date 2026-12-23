import * as Schema from "effect/Schema";
import type { Plan } from "#/domain/model";

/** Ids for test fixtures, branded as the dataset's are. */
export const familyId = Schema.decodeSync(
	Schema.String.pipe(Schema.brand("FamilyId")),
);
export const planId = Schema.decodeSync(
	Schema.String.pipe(Schema.brand("PlanId")),
);

/** A $20 plan with no caps or promotions, for tests to override. */
export function testPlan(overrides: Partial<Plan> = {}): Plan {
	return {
		id: planId("test-plan"),
		vendor: "Test",
		lab: "test",
		label: "Test Plan",
		monthlyPriceUsd: 20,
		harnesses: ["Claude Code"],
		families: [familyId("gemini-4-argon"), familyId("claude-opus-5-5")],
		limits: "weekly cap",
		allowanceKind: "rate-window",
		includedApiCreditUsd: 0,
		thirdPartyHarnessAllowed: false,
		confidence: "primary",
		sourceUrl: "https://example.com/pricing",
		reportedCap: null,
		publishedAllowance: null,
		weeklyShareByFamily: {},
		maxEffortByFamily: {},
		promotionByFamily: {},
		...overrides,
	};
}
