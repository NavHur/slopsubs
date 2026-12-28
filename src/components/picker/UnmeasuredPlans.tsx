import type { Plan } from "#/domain/model";
import { familyName } from "#/lib/families";
import { PlanPrice } from "./PlanRow";

/** The plans no chart can draw yet, with what is known of each. */
export function UnmeasuredPlans({ plans }: { plans: readonly Plan[] }) {
	if (plans.length === 0) return null;
	return (
		<details className="text-15md leading-snug">
			<summary className="min-h-11 cursor-pointer py-2.5 font-bold">
				Not yet measured ({plans.length})
			</summary>
			<ul>
				{plans.map((plan) => (
					<UnmeasuredPlan key={plan.id} plan={plan} />
				))}
			</ul>
		</details>
	);
}

function UnmeasuredPlan({ plan }: { plan: Plan }) {
	return (
		<li className="border-t-2 border-grid py-2.5">
			<a
				href={plan.sourceUrl}
				target="_blank"
				rel="noreferrer"
				className="action inline-flex min-h-6 items-center"
			>
				{plan.label}
			</a>{" "}
			<PlanPrice plan={plan} />
			<p className="text-14md text-muted">
				{plan.families.map(familyName).join(", ")}
			</p>
			<details className="text-14md text-muted">
				<summary
					aria-label={`Limits for ${plan.label}`}
					className="min-h-6 cursor-pointer pointer-coarse:py-2"
				>
					Limits
				</summary>
				<p>{plan.limits}</p>
			</details>
		</li>
	);
}
