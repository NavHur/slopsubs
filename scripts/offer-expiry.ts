// Offers and promotions about to end. build-plans refuses one the day after it
// ends, which halts every scheduled refresh, so it warns ahead of that day.

import type { Plan, PlanId } from "../src/domain/model.ts";
import { offerIdentity } from "../src/domain/offer-identity.ts";
import type { IsoDate } from "../src/domain/wire-schemas.ts";
import type { ResearchPlan } from "./plan-builder.ts";

/** How many days before an offer or promotion ends build-plans warns. */
export const EXPIRY_WARNING_DAYS = 7;

const MS_PER_DAY = 86_400_000;

/** A shipped plan's offer, or promotion on it, whose last day is
 * `daysLeft` days from today: 0 on its last day. */
export type EndingSoon =
	| {
			kind: "offer" | "usage";
			planId: PlanId;
			endsOn: typeof IsoDate.Type;
			daysLeft: number;
	  }
	| {
			kind: "promo";
			planId: PlanId;
			family: string;
			endsOn: typeof IsoDate.Type;
			daysLeft: number;
	  };

/** Whole days from one ISO date to another. */
function daysFrom(today: string, endsOn: string): number {
	return Math.round((Date.parse(endsOn) - Date.parse(today)) / MS_PER_DAY);
}

/** Every offer and promotion a shipped plan has, with no window applied. */
function offersAndPromotions(
	research: readonly Pick<ResearchPlan, "planId" | "offerEndsOn">[],
	plan: Pick<Plan, "id" | "promotionByFamily">,
) {
	const offerEndsOn = research.find(
		(row) => row.planId === plan.id,
	)?.offerEndsOn;
	return [
		...(offerEndsOn
			? [{ kind: "offer" as const, planId: plan.id, endsOn: offerEndsOn }]
			: []),
		...[
			...Map.groupBy(Object.entries(plan.promotionByFamily), ([, p]) =>
				offerIdentity(p),
			).values(),
		].map((group) => {
			const [, promotion] = group[0];
			const details = { planId: plan.id, endsOn: promotion.endsOn };
			if (promotion.usageFactor)
				return Object.assign(details, { kind: "usage" as const });
			const family = group.map(([name]) => name).join(", ");
			return Object.assign(details, { kind: "promo" as const, family });
		}),
	];
}

/**
 * The offers (research rows' `offerEndsOn`) and promotions of the shipped
 * `plans` whose last day is today or within EXPIRY_WARNING_DAYS after it,
 * soonest first. An already ended one is not listed: build-plans refuses it.
 */
export function endingSoon(
	research: readonly Pick<ResearchPlan, "planId" | "offerEndsOn">[],
	plans: readonly Pick<Plan, "id" | "promotionByFamily">[],
	today: string,
): EndingSoon[] {
	return plans
		.flatMap((plan) => offersAndPromotions(research, plan))
		.map((offer) =>
			Object.assign({}, offer, { daysLeft: daysFrom(today, offer.endsOn) }),
		)
		.filter(({ daysLeft }) => daysLeft >= 0 && daysLeft <= EXPIRY_WARNING_DAYS)
		.toSorted((a, b) => a.daysLeft - b.daysLeft);
}

/** "today", "tomorrow", or "in N days". */
function relativeDay(daysLeft: number): string {
	if (daysLeft === 0) return "today";
	if (daysLeft === 1) return "tomorrow";
	return `in ${daysLeft} days`;
}

const RUNBOOK = "docs/agents/data-refresh.md, “Offers ending soon”";

/** One line naming what ends, when, and the file to edit before it does. */
export function describeEndingSoon(offer: EndingSoon): string {
	const ends = `ends on ${offer.endsOn} (${relativeDay(offer.daysLeft)}), and build-plans refuses it the day after`;
	if (offer.kind === "usage")
		return `${offer.planId}: the usage promotion ${ends}. Remove usagePromotion from scripts/plan-families.ts and leave the regular cap unchanged (${RUNBOOK}).`;
	if (offer.kind !== "promo")
		return `${offer.planId}: the offer ${ends}. Remove its row from research/plans/<vendor>.json and its PLAN_FAMILIES entry in scripts/plan-families.ts (${RUNBOOK}).`;
	return `${offer.planId}: the ${offer.family} promotion ${ends}. Confirm the promotion ends and the family's new rates or allowance, update those if needed, and remove the ended promotion from the plan's promos in scripts/go-pricing.ts or scripts/credit-vendors.ts (${RUNBOOK}).`;
}
