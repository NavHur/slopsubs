import { plans as datasetPlans } from "#/data";
import type { Plan } from "#/domain/model";
import { hasUsagePromotion } from "#/domain/value";
import { CheckField } from "./CheckField";

const datasetHasPromotion = datasetPlans.some(hasUsagePromotion);

/** Values plans with their usage promotions, in the week and on every chart.
 * Gone while no plan has one. */
export function PromoToggle({
	promos,
	onChange,
	plans,
}: {
	promos: boolean;
	onChange: (promos: boolean) => void;
	plans?: readonly Plan[];
}) {
	if (!(plans?.some(hasUsagePromotion) ?? datasetHasPromotion)) return null;
	return (
		<CheckField checked={promos} onChange={onChange}>
			Count usage promotions
		</CheckField>
	);
}
