import { type ReactNode, useId } from "react";
import type { FitInputs, FitSearch } from "#/lib/fit";
import { modelsPhrase } from "#/lib/questionCopy";
import type { WeekUnit } from "#/lib/weekUnit";
import { EntryError } from "./EntryError";
import {
	AmountField,
	EffortSelect,
	ModelsWord,
	UnitSelect,
} from "./QuestionWords";
import { type NumberText, useNumberText } from "./useNumberText";

type WeekProps = {
	inputs: FitInputs;
	unit: WeekUnit;
	onChange: (patch: Partial<FitSearch>) => void;
	onUnitChange: (unit: WeekUnit) => void;
	/** The list of models under the box, and how to open it. */
	list: { open: boolean; listId: string; onPress: () => void };
};

/**
 * The week, as one sentence on the red: how much work, counted in what, and on
 * which models. Each underlined word in it changes the week.
 */
export function WeekWords({
	children,
	...week
}: WeekProps & {
	/** The amount's slider. */
	children: ReactNode;
}) {
	const { inputs, onChange } = week;
	const errorId = useId();
	const amount = useNumberText({
		value: inputs.amount,
		onNumber: (next) => next !== null && onChange({ amount: next }),
	});
	return (
		<>
			{amount.invalid && <EntryError id={errorId}>Enter an amount</EntryError>}
			<div className="grid grid-cols-1 items-end gap-x-7 lg:grid-cols-[minmax(0,1fr)_42%]">
				<WeekSentence {...week} amount={amount} errorId={errorId} />
				{children}
			</div>
		</>
	);
}

function WeekSentence({
	amount,
	errorId,
	...week
}: WeekProps & { amount: NumberText; errorId: string }) {
	const dollars = week.unit === "apiUsd";
	return (
		<div className="flex flex-wrap items-end gap-x-4 gap-y-2 md:flex-nowrap">
			<AmountField
				large
				dollars={dollars}
				label={dollars ? "Dollars a week" : "Tasks a week"}
				field={amount}
				errorId={errorId}
			/>
			<Counted {...week} dollars={dollars} />
		</div>
	);
}

/** What the amount counts, and what runs it. */
function Counted({
	inputs,
	unit,
	dollars,
	onChange,
	onUnitChange,
	list,
}: WeekProps & { dollars: boolean }) {
	return (
		<p className="min-w-40 flex-1 text-20md leading-[1.2] font-bold text-balance md:max-w-[27ch] md:text-24md">
			{dollars && "of work a week "}
			<UnitSelect unit={unit} onChange={onUnitChange} /> {!dollars && "a week "}
			{!dollars && (
				<EffortSelect
					effort={inputs.effort}
					onChange={(effort) => onChange({ effort })}
				/>
			)}{" "}
			on <ModelsWord text={modelsPhrase(inputs)} {...list} />
		</p>
	);
}
