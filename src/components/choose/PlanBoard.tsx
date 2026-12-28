import { memo, useMemo } from "react";
import type { PlanId } from "#/domain/model";
import { type Brand, type BrandedPlan, brandsOf } from "#/lib/brands";
import {
	LACK_WORDS,
	type PlanLack,
	planLacks,
	plansToCompare,
	thinEdgeNote,
} from "#/lib/planLacks";
import { sameMembers } from "#/lib/selections";
import { markedPrice, starNote } from "#/lib/verdictCopy";
import type { Comparison } from "../page/useComparison";
import { useBudgetEntry } from "../week/useBudgetEntry";
import { BoardTitle } from "./BoardTitle";
import { BudgetField, BudgetSelect } from "./BudgetField";
import { ClearButton } from "./ClearButton";
import { Toggle } from "./Toggle";

/** Every plan by brand, to pick the ones to compare, and the most that one may
 * cost. */
export function PlanBoard({
	comparison,
	headingId,
}: {
	comparison: Comparison;
	/** The ID of the list's heading, unless a dialog names the list. */
	headingId?: string;
}) {
	const { week, result, values, choice } = comparison;
	const { budget } = week.inputs;
	const entry = useBudgetEntry(budget, (next) => week.change({ budget: next }));
	const plans = useMemo(() => values.map(({ plan }) => plan), [values]);
	const brands = useMemo(() => brandsOf(plans), [plans]);
	const lacks = planLacks(result, values, budget);
	const star = starNote(plans);
	return (
		<>
			<div className="board-head">
				<BoardTitle id={headingId}>Plans</BoardTitle>
				<BudgetSelect budget={budget} entry={entry} />
			</div>
			{entry.open && <BudgetField entry={entry} />}
			<WhoPicks choice={choice} />
			<ThinEdges
				note={thinEdgeNote(lacks)}
				others={plansToCompare(plans, lacks)}
				choice={choice}
				paid={week.inputs.have}
			/>
			{brands.map((brand) => (
				<BrandPlans
					key={brand.name}
					brand={brand}
					lacks={lacks}
					comparison={comparison}
				/>
			))}
			<NoPlan comparison={comparison} />
			{star && <p className="pt-4">{star}</p>}
		</>
	);
}

/** Whether the page picks the plans for the week, or the visitor does. */
function WhoPicks({ choice }: { choice: Comparison["choice"] }) {
	const isEmpty = choice.ids.length === 0;
	const own = isEmpty
		? "Press the plans to compare."
		: "These are your own picks.";
	return (
		<div className="board-state">
			<Toggle on={choice.isAutomatic} onPress={choice.toggleAutomatic}>
				Pick for me
			</Toggle>
			<p>{choice.isAutomatic ? "Press a plan to choose your own." : own}</p>
			<ClearButton
				list="plans"
				isEmpty={isEmpty}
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

/** What a thin edge means, and all the other plans at one press while they are
 * few, beside the paid-for one if it is compared. That button goes once they
 * are picked, so it leaves the focus on the list's first. */
function ThinEdges({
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
						const board = currentTarget.closest("section, dialog");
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
	comparison: Comparison;
};

function BrandPlans({
	brand: { name, tool, plans },
	lacks,
	comparison: { choice },
}: BrandProps) {
	const picked = new Set(choice.ids);
	return (
		<div className="brand">
			<h3>
				<b>{name}</b> {tool}
			</h3>
			<div className="toggles">
				{plans.map((each) => (
					<PlanToggle
						key={each.plan.id}
						branded={each}
						lack={lacks.get(each.plan.id)}
						on={picked.has(each.plan.id)}
						onToggle={choice.toggle}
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
	onToggle,
}: {
	branded: BrandedPlan;
	lack: PlanLack | undefined;
	on: boolean;
	onToggle: (id: PlanId) => void;
}) {
	const brand = plan.label.slice(0, plan.label.length - short.length);
	return (
		<Toggle on={on} thin={lack !== undefined} onPress={() => onToggle(plan.id)}>
			<span className="sr-only">{brand}</span>
			{short} <span className="font-medium">{markedPrice(plan)}</span>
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
