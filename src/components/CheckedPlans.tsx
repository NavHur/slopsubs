import { useRef } from "react";
import type { Plan, PlanId } from "#/domain/model";
import { PLAN_LIST_ID } from "./planListIds";
import { ScrollRow } from "./ScrollRow";

/**
 * The checked plans, each a button that unchecks it. They keep to one row, so
 * checking a plan does not move the list under the pointer.
 */
export function CheckedPlans({
	plans,
	onRemove,
}: {
	plans: readonly Plan[];
	onRemove: (plan: PlanId) => void;
}) {
	const listRef = useRef<HTMLUListElement>(null);
	function remove(index: number, id: PlanId) {
		const chips = listRef.current?.querySelectorAll("button");
		// The removed chip would take focus with it.
		const next =
			chips?.[index + 1] ??
			chips?.[index - 1] ??
			document.getElementById(PLAN_LIST_ID);
		next?.focus({ preventScroll: true });
		onRemove(id);
	}
	return (
		<div className="mb-3 flex h-7 items-center max-lg:h-11">
			{plans.length === 0 ? (
				<p className="text-13md text-muted">No plan selected.</p>
			) : (
				<ScrollRow className="w-full">
					<ChipList listRef={listRef} plans={plans} onRemove={remove} />
				</ScrollRow>
			)}
		</div>
	);
}

function ChipList({
	listRef,
	plans,
	onRemove,
}: {
	listRef: React.RefObject<HTMLUListElement | null>;
	plans: readonly Plan[];
	onRemove: (index: number, id: PlanId) => void;
}) {
	return (
		<ul
			ref={listRef}
			aria-label="Selected plans"
			className="flex w-max gap-1.5"
		>
			{plans.map((plan, index) => (
				<li key={plan.id}>
					<PlanChip plan={plan} onClick={() => onRemove(index, plan.id)} />
				</li>
			))}
		</ul>
	);
}

function PlanChip({ plan, onClick }: { plan: Plan; onClick: () => void }) {
	return (
		<button
			type="button"
			aria-label={`Remove ${plan.label}`}
			onClick={onClick}
			className="flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border border-line px-2 text-12md text-fg transition-colors hover:border-subtle focus-visible:-outline-offset-2 max-lg:h-11 max-lg:px-3 max-lg:text-14md"
		>
			{plan.label}
			<span aria-hidden="true" className="text-subtle">
				×
			</span>
		</button>
	);
}
