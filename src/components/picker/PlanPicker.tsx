import { type ReactNode, useState } from "react";
import { samples } from "#/data";
import type { Plan, PlanId } from "#/domain/model";
import { type PlanValue, planValue } from "#/domain/value";
import type { PricingId, PricingStyle } from "#/lib/series";
import { starNote } from "#/lib/verdictCopy";
import { PlanRow, type PlanRowProps, PromotionLinks } from "./PlanRow";
import { UnmeasuredPlans } from "./UnmeasuredPlans";
import { isValued, type ValuedPlan } from "./valuedPlan";
import { vendorPromotions } from "./vendorPromotions";

type PlanPickerProps = {
	plans: readonly Plan[];
	selected: readonly PlanId[];
	/** How the charts draw each pricing they have lines for. */
	styles: ReadonlyMap<PricingId, PricingStyle>;
	onToggle: (plan: PlanId) => void;
};

/**
 * Every plan the charts can draw. Those picked when the list opened come
 * first, and stay there while it is open, so nothing moves under the pointer.
 */
export function PlanPicker({
	plans,
	selected,
	styles,
	onToggle,
}: PlanPickerProps) {
	const [opened] = useState(() => new Set(selected));
	const checked = new Set(selected);
	const values = plans.map((plan) => planValue(plan, samples));
	const first = values.filter(({ plan }) => opened.has(plan.id));
	const rest = values.filter(({ plan }) => !opened.has(plan.id));
	function stateOf({ plan }: PlanValue): PlanRowState {
		return {
			checked: checked.has(plan.id),
			style: styles.get(plan.id),
			onToggle: () => onToggle(plan.id),
		};
	}
	return (
		<>
			<MultiplesNote plans={plans} />
			<fieldset aria-label="Plans" className="min-w-0">
				<OpenedWith values={first} stateOf={stateOf} />
				<Vendors values={rest.filter(isValued)} stateOf={stateOf} />
			</fieldset>
			<UnmeasuredPlans
				plans={rest.filter((v) => !isValued(v)).map((v) => v.plan)}
			/>
		</>
	);
}

type PlanRowState = Pick<PlanRowProps, "checked" | "style" | "onToggle">;

/** The plans on the charts when the list opened, under no vendor's heading. */
function OpenedWith({
	values,
	stateOf,
}: {
	values: readonly PlanValue[];
	stateOf: (value: PlanValue) => PlanRowState;
}) {
	if (values.length === 0) return null;
	return (
		<PlanGroup heading="On the charts">
			{values.map((value) => (
				<PlanRow
					key={value.plan.id}
					value={value}
					promotions={ownPromotions(value)}
					{...stateOf(value)}
				/>
			))}
		</PlanGroup>
	);
}

/** All of a plan's promotions, for a row with no vendor's heading over it. */
function ownPromotions(value: PlanValue) {
	return isValued(value) ? vendorPromotions([value]).shared : [];
}

function MultiplesNote({ plans }: { plans: readonly Plan[] }) {
	return (
		<p className="mb-5 text-14md leading-snug text-muted">
			A multiple such as 12× is how many dollars of API usage each dollar of the
			plan buys at full cap. It varies by model. Effective cost is a task&apos;s
			API cost divided by it.
			{plans.some((plan) => plan.allowanceKind === "credit") &&
				" A credit plan sells a fixed amount of usage a month at the vendor's rates, not a rate window."}{" "}
			{starNote(plans)}
		</p>
	);
}

/** The sized plans by vendor, each vendor under the promotions they share. */
function Vendors({
	values,
	stateOf,
}: {
	values: readonly ValuedPlan[];
	stateOf: (value: PlanValue) => PlanRowState;
}) {
	const byVendor = Map.groupBy(values, ({ plan }) => plan.vendor);
	return [...byVendor].map(([vendor, group]) => {
		const { shared, rows } = vendorPromotions(group);
		return (
			<PlanGroup
				key={vendor}
				heading={vendor}
				aside={<PromotionLinks promotions={shared} />}
			>
				{rows.map(({ value, promotions }) => (
					<PlanRow
						key={value.plan.id}
						value={value}
						promotions={promotions}
						{...stateOf(value)}
					/>
				))}
			</PlanGroup>
		);
	});
}

function PlanGroup({
	heading,
	aside,
	children,
}: {
	heading: string;
	aside?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="mb-5">
			<div className="flex items-baseline justify-between gap-3 text-15md">
				<h3 className="text-16md font-black">{heading}</h3>
				{aside && <div className="flex gap-3">{aside}</div>}
			</div>
			<ul>{children}</ul>
		</div>
	);
}
