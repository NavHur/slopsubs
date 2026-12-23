import { plans as datasetPlans } from "#/data";
import type { Plan } from "#/domain/model";
import { hasUsagePromotion } from "#/domain/value";
import type { ChartView } from "#/lib/view";
import { PricingRow } from "./PricingRow";

const datasetHasPromotion = datasetPlans.some(hasUsagePromotion);

/** Values plans with their usage promotions, on every chart at once. Gone
 * while no plan has one. */
export function PromoToggle({
	view,
	onViewChange,
	plans,
}: {
	view: Pick<ChartView, "promos">;
	onViewChange: (patch: Pick<ChartView, "promos">) => void;
	plans?: readonly Plan[];
}) {
	if (!(plans?.some(hasUsagePromotion) ?? datasetHasPromotion)) return null;
	return (
		<PricingRow
			label="Promo pricing"
			checked={view.promos}
			onChange={() => onViewChange({ promos: !view.promos })}
			lineStyle={undefined}
			detail={null}
			value={null}
		/>
	);
}
