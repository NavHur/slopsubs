import { useState } from "react";
import type { Plan, PlanId } from "#/domain/model";
import { toggled } from "#/lib/view";
import { PlanPicker } from "./PlanPicker";

/** The plan list over `plans`, picking and unpicking them as the page would. */
export function Picking({
	plans,
	picked,
}: {
	plans: readonly Plan[];
	picked?: readonly PlanId[];
}) {
	const [selected, setSelected] = useState(picked ?? []);
	return (
		<PlanPicker
			plans={plans}
			selected={selected}
			styles={new Map()}
			onToggle={(id) => setSelected(toggled(selected, id))}
		/>
	);
}
