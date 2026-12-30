import { memo, useCallback, useMemo } from "react";
import type { Plan, PlanId } from "#/domain/model";
import { type Brand, type BrandedPlan, brandsOf } from "#/lib/brands";
import {
	LACK_WORDS,
	type PlanLack,
	planLacks,
	plansToCompare,
	faintNote,
} from "#/lib/planLacks";
import { sameMembers } from "#/lib/selections";
import { markedPrice, starNote } from "#/lib/verdictCopy";
import type { Comparison } from "../page/useComparison";
import { useBudgetEntry } from "../week/useBudgetEntry";
import { BudgetField, BudgetSelect } from "./BudgetField";
import { ClearButton } from "./ClearButton";
import { Toggle } from "./Toggle";

/** Every plan by brand, to pick the ones to compare, and the most that one may
 * cost. */
export function PlanBoard({ comparison }: { comparison: Comparison }) {
	const { week, result, values, choice } = comparison;
	const { swapped, press } = usePress(comparison);
	const { budget } = week.inputs;
	const entry = useBudgetEntry(budget, (next) => week.change({ budget: next }));
	const plans = useMemo(() => values.map(({ plan }) => plan), [values]);
	const brands = useMemo(() => brandsOf(plans), [plans]);
	const lacks = planLacks(result, values, budget);
	const star = starNote(plans);
	return (
		<>
			<BudgetSelect budget={budget} entry={entry} />
			{entry.open && <BudgetField entry={entry} />}
			<WhoPicks choice={choice} swapped={swapped} />
			<FaintPlans
				note={faintNote(lacks)}
				others={plansToCompare(plans, lacks)}
				choice={choice}
				paid={week.inputs.have}
			/>
			{brands.map((brand) => (
				<BrandPlans
					key={brand.name}
					brand={brand}
					lacks={lacks}
					choice={choice}
					onPress={press}
				/>
			))}
			<NoPlan comparison={comparison} />
			{star && <p className="pt-4">{star}</p>}
		</>
	);
}

/** What a press on a plan does: it compares the plan or takes it out, or puts it
 * in the place of the one to swap. That one is null when there is none, or once
 * it is no longer compared. */
function usePress({ choice, lists, picked }: Comparison) {
	const { open, keepSwapping } = lists;
	const swapped = picked.find(({ id }) => id === open?.inPlaceOf) ?? null;
	const from = swapped?.id;
	const press = useCallback(
		(id: PlanId) => {
			if (from === undefined || id === from) {
				choice.toggle(id);
				return;
			}
			// A compared plan is in already, so only the swapped one leaves.
			if (choice.ids.includes(id)) {
				choice.toggle(from);
				return;
			}
			choice.swap(from, id);
			keepSwapping(id);
		},
		[choice, from, keepSwapping],
	);
	return { swapped, press };
}

/** What the next press on a plan does, or whose picks these are. */
function pressNote(
	{ ids, isAutomatic }: Comparison["choice"],
	swapped: Plan | null,
): string {
	if (swapped) return `Press a plan to put in place of ${swapped.label}.`;
	if (isAutomatic) return "Press a plan to choose your own.";
	return ids.length === 0
		? "Press the plans to compare."
		: "These are your own picks.";
}

/** Whether the page picks the plans for the week, or the visitor does. */
function WhoPicks({
	choice,
	swapped,
}: {
	choice: Comparison["choice"];
	swapped: Plan | null;
}) {
	return (
		<div className="board-state">
			<Toggle on={choice.isAutomatic} onPress={choice.toggleAutomatic}>
				Pick for me
			</Toggle>
			<p>{pressNote(choice, swapped)}</p>
			<ClearButton
				list="plans"
				isEmpty={choice.ids.length === 0}
				onClear={() => choice.pick([])}
			/>
		</div>
	);
}

/** These plans, and the paid-for one if it is compared already. */
function keepingPaid(
	plans: readonly PlanId[],
	compared: readonly PlanId[],
	paid: string | null,
): readonly PlanId[] {
	const own = compared.find((id) => id === paid);
	return own && !plans.includes(own) ? [...plans, own] : plans;
}

/** What a faint plan lacks, and all the other plans at one press while they are
 * few, beside the paid-for one if it is compared. That button goes once they
 * are picked, so it leaves the focus on the list's first. */
function FaintPlans({
	note,
	others,
	choice,
	paid,
}: {
	note: string | null;
	others: readonly PlanId[];
	choice: Comparison["choice"];
	paid: string | null;
}) {
	const next = keepingPaid(others, choice.ids, paid);
	const isOffered = others.length > 0 && !sameMembers(next, choice.ids);
	if (note === null && !isOffered) return null;
	return (
		<div className="flex flex-wrap items-center gap-x-2.5 pt-2.5">
			{note && <p>{note}</p>}
			{isOffered && (
				<button
					type="button"
					onClick={({ currentTarget }) => {
						const board = currentTarget.closest("dialog");
						board?.querySelector<HTMLElement>(".toggles .toggle")?.focus();
						choice.pick(next);
					}}
					className="action min-h-6"
				>
					Compare the other {others.length}
					<span className="sr-only"> plans</span>
				</button>
			)}
		</div>
	);
}

type BrandProps = {
	brand: Brand;
	lacks: ReadonlyMap<PlanId, PlanLack>;
	choice: Comparison["choice"];
	onPress: (id: PlanId) => void;
};

function BrandPlans({
	brand: { name, tool, plans },
	lacks,
	choice,
	onPress,
}: BrandProps) {
	const picked = new Set(choice.ids);
	return (
		<div className="brand">
			<h3>
				<b>{name}</b> <span className="brand-tool">{tool}</span>
			</h3>
			<div className="toggles">
				{plans.map((each) => (
					<PlanToggle
						key={each.plan.id}
						branded={each}
						lack={lacks.get(each.plan.id)}
						on={picked.has(each.plan.id)}
						onPress={onPress}
					/>
				))}
			</div>
		</div>
	);
}

/** A plan by its name inside its brand, and its price. There is one for every
 * plan, and a step of the slider seldom changes any. */
const PlanToggle = memo(function PlanToggle({
	branded: { plan, short },
	lack,
	on,
	onPress,
}: {
	branded: BrandedPlan;
	lack: PlanLack | undefined;
	on: boolean;
	onPress: (id: PlanId) => void;
}) {
	const brand = plan.label.slice(0, plan.label.length - short.length);
	return (
		<Toggle
			on={on}
			faint={lack !== undefined}
			hint={lack ? `${plan.label}: ${LACK_WORDS[lack]}` : plan.label}
			onPress={() => onPress(plan.id)}
		>
			<span className="sr-only">{brand}</span>
			<span className="tier">{short} </span>
			<span className="price-mark font-medium">{markedPrice(plan)}</span>
			{lack && <span className="sr-only">, {LACK_WORDS[lack]}</span>}
		</Toggle>
	);
});

/** Paying per token, which stands beside the plans. */
function NoPlan({ comparison: { api, choice } }: { comparison: Comparison }) {
	return (
		<div className="brand">
			<h3>
				<b>No plan</b>
			</h3>
			<Toggle on={api} onPress={choice.toggleApi}>
				Pay per token
			</Toggle>
		</div>
	);
}
