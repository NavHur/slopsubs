import type { Plan } from "#/domain/model";
import type { FitInputs, FitSearch } from "#/lib/fit";
import type { OwnPlanAdvice } from "#/lib/ownPlan";
import { EntryError } from "./EntryError";
import { OwnPlanSelect } from "./OwnPlanSelect";
import { AmountField, BudgetSelect } from "./QuestionWords";
import { type BudgetEntry, useBudgetEntry } from "./useBudgetEntry";

type MoneyWordsProps = {
	inputs: FitInputs;
	/** The plan they pay for already, if they said. */
	own: Plan | null;
	/** Null while there is nothing to weigh it against. */
	advice: OwnPlanAdvice | null;
	onChange: (patch: Partial<FitSearch>) => void;
};

/** What the visitor pays: the most a plan may cost, and the plan they have,
 * with whether to keep it. */
export function MoneyWords({ inputs, onChange, ...have }: MoneyWordsProps) {
	const budget = useBudgetEntry(inputs.budget, (next) =>
		onChange({ budget: next }),
	);
	return (
		<>
			{budget.open && budget.field.invalid && (
				<EntryError id={budget.errorId}>Enter a budget</EntryError>
			)}
			<div className="flex flex-wrap gap-x-7 gap-y-1.5 text-20md leading-[1.4] lg:text-22md">
				<BudgetWords budget={inputs.budget} entry={budget} />
				<OwnPlanWords {...have} onChange={onChange} />
			</div>
		</>
	);
}

function OwnPlanWords({
	own,
	advice,
	onChange,
}: Omit<MoneyWordsProps, "inputs">) {
	return (
		<p>
			You pay for{" "}
			<OwnPlanSelect own={own} onChange={(have) => onChange({ have })} />{" "}
			{advice?.call && <b>{advice.call}</b>} {advice?.reason}
		</p>
	);
}

/** The choice of budgets, and the field for another. */
function BudgetWords({
	budget,
	entry,
}: {
	budget: number | null;
	entry: BudgetEntry;
}) {
	return (
		<p>
			Find a box{" "}
			<BudgetSelect
				budget={budget}
				other={entry.open}
				onOther={() => entry.ask()}
				onChange={(next) => entry.choose(next)}
			/>{" "}
			{entry.open && <BudgetField entry={entry} />}
		</p>
	);
}

function focusOnMount(field: HTMLInputElement | null) {
	field?.focus();
}

/** Left blank, it goes back to any budget once another control takes the focus.
 * It stays when the focus leaves with the window, or as a phone's menu shuts. */
function BudgetField({ entry }: { entry: BudgetEntry }) {
	return (
		<span className="inline-flex max-w-full items-baseline gap-[0.25em] whitespace-nowrap">
			<AmountField
				dollars
				label="Dollars a month"
				field={entry.field}
				errorId={entry.errorId}
				ref={entry.asked ? focusOnMount : undefined}
				onBlur={({ target: { value, validity }, relatedTarget }) => {
					const blank = value === "" && !validity.badInput;
					if (blank && relatedTarget) entry.close();
				}}
			/>{" "}
			<span>a month.</span>
		</span>
	);
}
