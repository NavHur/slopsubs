import type { PlanId } from "#/domain/model";
import type { PricingId, PricingStyle } from "#/lib/series";
import type { ListedPromotion, ValuedPlan } from "./picker/valuedPlan";
import {
	PlanMultiple,
	PlanPrice,
	PricingRow,
	PromotionLinks,
} from "./PricingRow";

/** One vendor's plans, under the promotions they all share. */
export type VendorPlans = {
	vendor: string;
	shared: readonly ListedPromotion[];
	rows: readonly PlanRowData[];
};

type PlanRowData = {
	value: ValuedPlan;
	promotions: readonly ListedPromotion[];
};

type RowState = {
	checked: ReadonlySet<PlanId>;
	/** How the chart draws each pricing it has lines for. */
	styles: ReadonlyMap<PricingId, PricingStyle>;
	onToggle: (plan: PlanId) => void;
};

export function VendorSection({
	vendor,
	shared,
	rows,
	...state
}: VendorPlans & RowState) {
	return (
		<div className="mb-3 grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 text-12md text-muted">
			<h3 className="font-medium text-subtle">{vendor}</h3>
			<div className="flex gap-2">
				<PromotionLinks promotions={shared} />
			</div>
			<VendorRows rows={rows} {...state} />
		</div>
	);
}

function VendorRows({ rows, ...state }: Pick<VendorPlans, "rows"> & RowState) {
	return (
		<ul className="col-span-2">
			{rows.map((row) => (
				<VendorRow key={row.value.plan.id} {...row} {...state} />
			))}
		</ul>
	);
}

function VendorRow({
	value,
	promotions,
	checked,
	styles,
	onToggle,
}: PlanRowData & RowState) {
	return (
		<li>
			<PricingRow
				label={value.plan.label}
				checked={checked.has(value.plan.id)}
				onChange={() => onToggle(value.plan.id)}
				lineStyle={styles.get(value.plan.id)}
				detail={<PlanPrice plan={value.plan} />}
				value={<PlanMultiple value={value} promotions={promotions} />}
			/>
		</li>
	);
}
