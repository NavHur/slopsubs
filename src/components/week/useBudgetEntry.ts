import { useId, useState } from "react";
import { BUDGETS } from "#/lib/questionCopy";
import { useNumberText } from "./useNumberText";

/** The budget typed by hand: the field stays open from when it is asked for, or
 * a budget not on offer arrives, until another choice closes it. */
export function useBudgetEntry(
	budget: number | null,
	onBudget: (budget: number | undefined) => void,
) {
	const unlisted = budget !== null && !BUDGETS.includes(budget);
	const [open, setOpen] = useState(unlisted);
	const [asked, setAsked] = useState(false);
	if (unlisted && !open) setOpen(true);
	const errorId = useId();
	const field = useNumberText({
		value: budget,
		onNumber: (next) => onBudget(next ?? undefined),
		clears: true,
	});
	function close() {
		setOpen(false);
		setAsked(false);
		field.reset();
	}
	return {
		open,
		/** Whether the visitor opened it, so it takes the focus. */
		asked,
		field,
		errorId,
		close,
		ask() {
			setOpen(true);
			setAsked(true);
		},
		choose(next: number | undefined) {
			close();
			onBudget(next);
		},
	};
}

export type BudgetEntry = ReturnType<typeof useBudgetEntry>;
