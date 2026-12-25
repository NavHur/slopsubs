import { offerIdentity } from "#/domain/offer-identity";
import { usagePromotionsOn } from "#/domain/value";
import type { ListedPromotion, UsagePromotion, ValuedPlan } from "./valuedPlan";

/** Names the families `promo` covers on `group`, if it leaves any out. */
function listed(
	promo: UsagePromotion,
	group: readonly ValuedPlan[],
): ListedPromotion {
	const id = offerIdentity(promo);
	const all = group.flatMap(({ plan }) =>
		plan.families.map((family) => {
			const running = plan.promotionByFamily[family];
			const covered =
				running?.usageFactor !== undefined && offerIdentity(running) === id;
			return { family, covered };
		}),
	);
	const only = all.every((f) => f.covered)
		? []
		: all.filter((f) => f.covered).map((f) => f.family);
	return { ...promo, onlyFamilies: [...new Set(only)] };
}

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
		shared: (byPlan[0] ?? [])
			.filter(onEvery)
			.map((promo) => listed(promo, group)),
		rows: group.map((value, index) => ({
			value,
			promotions: byPlan[index]
				.filter((promo) => !onEvery(promo))
				.map((promo) => listed(promo, [value])),
		})),
	};
}
