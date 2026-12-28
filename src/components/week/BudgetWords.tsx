import type { ReactNode } from "react";
import { budgetPhrase } from "#/lib/questionCopy";
import { AmountField, BudgetSelect } from "./QuestionWords";
import type { BudgetEntry } from "./useBudgetEntry";

/** The budget's words: the choice of amounts, and the field for another. */
export function BudgetWords({
	budget,
	entry,
}: {
	budget: number | null;
	entry: BudgetEntry;
}) {
	return (
		<>
			<BudgetSelect
				budget={budget}
				other={entry.open}
				onOther={() => entry.ask()}
				onChange={(next) => entry.choose(next)}
			/>
			{entry.open && <OwnAmount entry={entry} />}
		</>
	);
}

/** The other amount's words, after the choice that leads into them. */
function OwnAmount({ entry }: { entry: BudgetEntry }) {
	return (
		<>
			{" "}
			<Monthly>
				<BudgetField entry={entry} />
			</Monthly>
		</>
	);
}

function focusOnMount(field: HTMLInputElement | null) {
	field?.focus();
}

/** Left blank, it goes back to any budget once another control takes the focus.
 * It stays when the focus leaves with the window, or as a phone's menu shuts. */
function BudgetField({ entry }: { entry: BudgetEntry }) {
	return (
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
		/>
	);
}

/** The amount, with "a month?" kept on its line. */
function Monthly({ children }: { children: ReactNode }) {
	return (
		<span className="inline-flex max-w-full items-baseline gap-[0.25em] whitespace-nowrap">
			{children} <span>a month?</span>
		</span>
	);
}

/** A word as wide as it is drawn, for the unseen copy of the question. */
export function HeldWord({ text }: { text: string }) {
	return <span className="handle inline-block tabular-nums">{text}</span>;
}

/** The typed amount's room, which gives way where the field over it does. */
function HeldAmount({ budget }: { budget: number | null }) {
	return (
		<span className="overflow-hidden">
			<HeldWord text={`$${budget ?? 0}`} />
		</span>
	);
}

/** The budget's words in the form they are in, only to keep their room. */
export function HeldBudget({
	budget,
	other,
}: {
	budget: number | null;
	other: boolean;
}) {
	if (!other) return <HeldWord text={`${budgetPhrase(budget)}?`} />;
	return (
		<>
			<HeldWord text="for up to" />{" "}
			<Monthly>
				<HeldAmount budget={budget} />
			</Monthly>
		</>
	);
}
