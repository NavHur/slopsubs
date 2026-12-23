import type { Plan } from "#/domain/model";
import { familyName } from "#/lib/families";
import { PlanPrice } from "./PricingRow";

export function UnmeasuredPlans({ plans }: { plans: readonly Plan[] }) {
	return (
		<details className="group text-13md max-lg:text-15md">
			<summary className="cursor-pointer py-1 text-muted hover:text-fg max-lg:py-3">
				Not yet measured ({plans.length})
			</summary>
			{[...Map.groupBy(plans, (plan) => plan.vendor)].map(([vendor, group]) => (
				<UnmeasuredVendor key={vendor} vendor={vendor} plans={group} />
			))}
		</details>
	);
}

function UnmeasuredVendor({
	vendor,
	plans,
}: {
	vendor: string;
	plans: readonly Plan[];
}) {
	return (
		<div className="mt-2">
			<h3 className="text-12md font-medium text-subtle">{vendor}</h3>
			<ul>
				{plans.map((plan) => (
					<UnmeasuredRow key={plan.id} plan={plan} />
				))}
			</ul>
		</div>
	);
}

function UnmeasuredRow({ plan }: { plan: Plan }) {
	return (
		<li className="flex items-center gap-2 py-0.5 max-lg:min-h-11">
			<UnmeasuredDetail plan={plan} />
			<span className="ml-auto">
				<PlanPrice plan={plan} />
			</span>
		</li>
	);
}

function UnmeasuredDetail({ plan }: { plan: Plan }) {
	return (
		<span className="min-w-0">
			<a
				href={plan.sourceUrl}
				target="_blank"
				rel="noreferrer"
				className="block min-h-6 truncate text-muted hover:text-fg"
			>
				{plan.label}
			</a>
			<span className="block text-11md leading-4 text-subtle">
				{plan.families.map(familyName).join(", ")}
			</span>
			<LimitsDisclosure plan={plan} />
		</span>
	);
}

function LimitsDisclosure({ plan }: { plan: Plan }) {
	return (
		<details className="text-11md leading-4 text-subtle">
			<summary
				aria-label={`Limits for ${plan.label}`}
				className="min-h-6 cursor-pointer max-lg:py-2"
			>
				Limits
			</summary>
			<p>{plan.limits}</p>
		</details>
	);
}
