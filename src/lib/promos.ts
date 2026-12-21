import { plans } from "#/data";
import type { Plan } from "#/domain/model";
import { atRegularUsage, hasUsagePromotion } from "#/domain/value";

const REGULAR_PLANS: readonly Plan[] = plans.map(atRegularUsage);

/** Every plan, with its usage promotions or at its regular usage. */
export function plansPriced(promos: boolean): readonly Plan[] {
	return promos ? plans : REGULAR_PLANS;
}

/** Whether promo pricing changes any plan; without one there is no toggle. */
export const HAS_USAGE_PROMOTIONS = plans.some(hasUsagePromotion);
