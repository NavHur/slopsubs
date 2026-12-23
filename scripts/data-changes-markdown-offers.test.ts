import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { PlanIdSchema } from "../src/domain/model.ts";
import { none, valueChange } from "./data-changes-markdown-fixtures.ts";
import { renderDataChanges } from "./data-changes-markdown.ts";
import type { EndingSoon } from "./offer-expiry.ts";

describe("offers ending soon", () => {
	it("leads with the offers ending soon, naming the file to edit", () => {
		const body = renderDataChanges({ ...none, planValues: [valueChange] }, [
			{
				kind: "offer",
				planId: Schema.decodeSync(PlanIdSchema)("google-ai-pro-annual"),
				endsOn: "2026-12-01",
				daysLeft: 0,
			},
			{
				kind: "promo",
				planId: Schema.decodeSync(PlanIdSchema)("opencode-go"),
				family: "gemini-4-argon",
				endsOn: "2026-12-04",
				daysLeft: 3,
			},
		]);
		expect(body.split("\n").slice(0, 4)).toEqual([
			"### Offers ending soon",
			"",
			"- google-ai-pro-annual: the offer ends on 2026-12-01 (today), and build-plans refuses it the day after. Remove its row from research/plans/\\<vendor>.json and its PLAN_FAMILIES entry in scripts/plan-families.ts (docs/agents/data-refresh.md, “Offers ending soon”).",
			"- opencode-go: the gemini-4-argon promotion ends on 2026-12-04 (in 3 days), and build-plans refuses it the day after. Confirm the promotion ends and the family's new rates or allowance, update those if needed, and remove the ended promotion from the plan's promos in scripts/go-pricing.ts or scripts/credit-vendors.ts (docs/agents/data-refresh.md, “Offers ending soon”).",
		]);
		expect(body).toContain("### Plan value multiples");
	});
});

describe("many or no expiry warnings", () => {
	it("lists every expiry warning even when there are more than 40", () => {
		const offers = Array.from(
			{ length: 42 },
			(_, index): Extract<EndingSoon, { kind: "promo" }> => ({
				kind: "promo",
				planId: Schema.decodeSync(PlanIdSchema)("opencode-go"),
				family: `family-${index}`,
				endsOn: "2026-12-01",
				daysLeft: 0,
			}),
		);
		const body = renderDataChanges(none, offers);
		for (const offer of offers)
			expect(body).toContain(
				`- ${offer.planId}: the ${offer.family} promotion ends on 2026-12-01`,
			);
		expect(body).not.toContain("…and");
	});

	it("leaves the body as it was when nothing ends soon", () => {
		const changes = { ...none, planValues: [valueChange] };
		const body = renderDataChanges(changes, []);
		expect(body).not.toContain("Offers ending soon");
		expect(body.startsWith("### Plan value multiples")).toBe(true);
	});
});
