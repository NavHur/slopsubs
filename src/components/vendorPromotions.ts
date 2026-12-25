import { offerIdentity } from "#/domain/offer-identity";
import { usagePromotionsOn } from "#/domain/value";
import type { ListedPromotion, UsagePromotion, ValuedPlan } from "./valuedPlan";

/** Names the families `promo` covers on `plan`, if it leaves any out. */
function listed(promo: UsagePromotion, { plan }: ValuedPlan): ListedPromotion {
	const id = offerIdentity(promo);
	const covered = plan.families.filter((family) => {
		const running = plan.promotionByFamily[family];
		return running?.usageFactor !== undefined && offerIdentity(running) === id;
	});
	const onlyFamilies = covered.length === plan.families.length ? [] : covered;
	return { ...promo, onlyFamilies };
}

/** Equal for one offer named with the same models. */
function labelIdentity(promo: ListedPromotion) {
	return JSON.stringify([offerIdentity(promo), [...promo.onlyFamilies].sort()]);
}

/** Splits a vendor's usage promotions into those every plan labels alike,
 * which its heading names once, and each plan's others. */
export function vendorPromotions(group: readonly ValuedPlan[]) {
	const byPlan = group.map((value) =>
		usagePromotionsOn(value.plan, value.plan.families).map((promo) =>
			listed(promo, value),
		),
	);
	const labels = byPlan.map((promos) => new Set(promos.map(labelIdentity)));
	function onEvery(promo: ListedPromotion) {
		return labels.every((ids) => ids.has(labelIdentity(promo)));
	}
	return {
		shared: (byPlan[0] ?? []).filter(onEvery),
		rows: group.map((value, index) => ({
			value,
			promotions: byPlan[index].filter((promo) => !onEvery(promo)),
		})),
	};
}
