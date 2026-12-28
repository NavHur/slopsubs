import type { FocusEvent } from "react";
import { ENTRY_RANGE } from "#/lib/numberEntry";
import { BUDGETS, budgetPhrase } from "#/lib/questionCopy";
import { EntryError } from "../week/EntryError";
import type { BudgetEntry } from "../week/useBudgetEntry";
import { BoxedSelect } from "./BoxedSelect";

const NO_BUDGET = "none";
const OTHER_BUDGET = "other";

function chosen(budget: number | null, isOther: boolean): string {
	if (isOther) return OTHER_BUDGET;
	return budget === null ? NO_BUDGET : String(budget);
}

/** The most a plan may cost: one of the amounts on offer, or another. */
export function BudgetSelect({
	budget,
	entry,
}: {
	budget: number | null;
	entry: BudgetEntry;
}) {
	function choose(value: string) {
		if (value === OTHER_BUDGET) entry.ask();
		else entry.choose(value === NO_BUDGET ? undefined : Number(value));
	}
	return (
		<BoxedSelect
			label="Monthly budget"
			value={chosen(budget, entry.open)}
			onChange={choose}
		>
			<option value={NO_BUDGET}>{budgetPhrase(null)}</option>
			{BUDGETS.map((usd) => (
				<option key={usd} value={usd}>
					{budgetPhrase(usd)}
				</option>
			))}
			<option value={OTHER_BUDGET}>Another amount</option>
		</BoxedSelect>
	);
}

function focusOnMount(field: HTMLInputElement | null) {
	field?.focus();
}

/** Whether another control took the focus from a blank field. When it leaves
 * with the window, or as a phone's menu shuts, none does. */
function isLeftBlank({
	target: { value, validity },
	relatedTarget,
}: FocusEvent<HTMLInputElement>): boolean {
	return value === "" && !validity.badInput && relatedTarget !== null;
}

/** The field for another amount. Left blank, it goes back to any price. */
export function BudgetField({
	entry: { field, errorId, asked, close },
}: {
	entry: BudgetEntry;
}) {
	return (
		<div className="pt-2">
			<label className="flex items-center gap-2.5 font-bold">
				Up to $
				<input
					ref={asked ? focusOnMount : undefined}
					type="number"
					inputMode="decimal"
					min={ENTRY_RANGE.minimum}
					max={ENTRY_RANGE.maximum}
					step="any"
					aria-label="Dollars a month"
					aria-invalid={field.invalid || undefined}
					aria-describedby={field.invalid ? errorId : undefined}
					value={field.text}
					onInput={field.onInput}
					onBlur={(event) => {
						if (isLeftBlank(event)) close();
					}}
					className="entry-box w-22 no-spin tabular-nums"
				/>
				a month
			</label>
			{field.invalid && <EntryError id={errorId}>Enter a budget</EntryError>}
		</div>
	);
}
