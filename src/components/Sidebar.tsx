import { samples } from "#/data";
import type { Plan, PlanId } from "#/domain/model";
import { planValue } from "#/domain/value";
import { plansPriced } from "#/lib/promos";
import type { PricingId, PricingStyle } from "#/lib/series";
import { CheckedPlans } from "./CheckedPlans";
import { isValued, type ValuedPlan } from "./picker/valuedPlan";
import { vendorPromotions } from "./picker/vendorPromotions";
import { PLAN_LIST_ID, PLANS_HEADING_ID } from "./planListIds";
import { PricingGroup, type PricingView } from "./PricingGroup";
import { UnmeasuredPlans } from "./UnmeasuredPlans";
import { type VendorPlans, VendorSection } from "./VendorSection";

/** Splits plans by whether their weekly cap is known, working each out once. */
function byCapacity(plans: readonly Plan[]) {
	const valued: ValuedPlan[] = [];
	const unmeasured: Plan[] = [];
	for (const plan of plans) {
		const value = planValue(plan, samples);
		if (isValued(value)) valued.push(value);
		else unmeasured.push(plan);
	}
	return { valued, unmeasured };
}

type PlanRowsProps = {
	plans: readonly Plan[];
	selected: readonly PlanId[];
	/** How the chart draws each pricing it has lines for. */
	styles: ReadonlyMap<PricingId, PricingStyle>;
	view: PricingView;
	onViewChange: (patch: Partial<PricingView>) => void;
	onToggle: (plan: PlanId) => void;
};
export function PlanList(props: Omit<PlanRowsProps, "plans">) {
	return <PlanRows {...props} plans={plansPriced(props.view.promos)} />;
}
export function PlanRows(props: PlanRowsProps) {
	const { plans, selected, styles, view, onViewChange, onToggle } = props;
	const checked = new Set(selected);
	return (
		<section aria-labelledby={PLANS_HEADING_ID}>
			<h2 id={PLANS_HEADING_ID} className="sr-only">
				Plans
			</h2>
			<CheckedPlans
				plans={plans.filter((plan) => checked.has(plan.id))}
				onRemove={onToggle}
			/>
			<p className="mb-3 text-11md leading-4 text-subtle">
				Effective cost = API cost ÷ value multiple. The multiples are at full
				cap.
			</p>
			<PricingGroup
				view={view}
				onViewChange={onViewChange}
				apiStyle={styles.get("api")}
			/>
			<PlanFieldset
				plans={plans}
				checked={checked}
				styles={styles}
				onToggle={onToggle}
			/>
		</section>
	);
}

/** Every plan's checkbox, by vendor, then the plans with no known cap. */
function PlanFieldset({
	plans,
	checked,
	styles,
	onToggle,
}: Pick<PlanRowsProps, "plans" | "styles" | "onToggle"> & {
	checked: ReadonlySet<PlanId>;
}) {
	const { valued, unmeasured } = byCapacity(plans);
	const vendors = [...Map.groupBy(valued, (v) => v.plan.vendor)].map(
		([vendor, group]): VendorPlans => {
			const { shared, rows } = vendorPromotions(group);
			return { vendor, shared, rows };
		},
	);
	return (
		<fieldset
			id={PLAN_LIST_ID}
			tabIndex={-1}
			className="min-w-0"
			aria-labelledby={PLANS_HEADING_ID}
		>
			{valued.length === 0 && <NoneMeasured />}
			{vendors.map((group) => (
				<VendorSection
					key={group.vendor}
					{...group}
					checked={checked}
					styles={styles}
					onToggle={onToggle}
				/>
			))}
			{unmeasured.length > 0 && <UnmeasuredPlans plans={unmeasured} />}
		</fieldset>
	);
}

function NoneMeasured() {
	return (
		<p className="mb-3 text-12md leading-5 text-muted">
			No plan measured yet. Record <code>/usage</code> marks with{" "}
			<code>bun run measure</code> to plot one.
		</p>
	);
}
