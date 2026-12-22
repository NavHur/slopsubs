import { HAS_USAGE_PROMOTIONS } from "#/lib/promos";
import type { ChartView } from "#/lib/view";
import { PricingRow } from "./PricingRow";

/** Values plans with their usage promotions, on every chart at once. Gone
 * while no plan has one. */
export function PromoToggle({
	view,
	onViewChange,
}: {
	view: Pick<ChartView, "promos">;
	onViewChange: (patch: Pick<ChartView, "promos">) => void;
}) {
	if (!HAS_USAGE_PROMOTIONS) return null;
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
