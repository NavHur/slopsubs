import { offerIdentity } from "#/domain/offer-identity";
import { usagePromotionsOn } from "#/domain/value";
import type { UsagePromotion, ValuedPlan } from "./valuedPlan";

/** Splits a vendor's usage promotions into those on every plan, which its
 * heading names once, and each plan's others. */
export function vendorPromotions(group: readonly ValuedPlan[]) {
	const byPlan = group.map(({ plan }) =>
		usagePromotionsOn(plan, plan.families),
	);
	const offers = byPlan.map((promos) => new Set(promos.map(offerIdentity)));
	const sharedIds = new Set(
		[...(offers[0] ?? [])].filter((id) => offers.every((ids) => ids.has(id))),
	);
	function onEvery(promo: UsagePromotion) {
		return sharedIds.has(offerIdentity(promo));
	}
	return {
		shared: (byPlan[0] ?? []).filter(onEvery),
		rows: group.map((value, index) => ({
			value,
			promotions: byPlan[index].filter((promo) => !onEvery(promo)),
		})),
	};
}
