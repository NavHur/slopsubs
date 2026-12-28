import { cn } from "cn";
import { type ReactNode, useId, useState } from "react";
import type { FitInputs, FitSearch } from "#/lib/fit";
import { ENTRY_RANGE_WORDS } from "#/lib/numberEntry";
import { effortPhrase, modelsPhrase, unitPhrase } from "#/lib/questionCopy";
import type { WeekUnit } from "#/lib/weekUnit";
import { BudgetWords, HeldBudget, HeldWord } from "./BudgetWords";
import {
	AmountField,
	EffortSelect,
	ModelsWord,
	UnitSelect,
} from "./QuestionWords";
import { type BudgetEntry, useBudgetEntry } from "./useBudgetEntry";
import { type NumberText, useNumberText } from "./useNumberText";
import { WeekModels } from "./WeekModels";

type WeekEdits = {
	inputs: FitInputs;
	unit: WeekUnit;
	onChange: (patch: Partial<FitSearch>) => void;
	onUnitChange: (unit: WeekUnit) => void;
};

/**
 * The question the page answers, as one sentence. Each underlined word in it
 * changes the week: its models, its amount and unit, and the budget.
 */
export function Question({
	largest,
	...week
}: WeekEdits & {
	/** The largest amount the strip under it reaches. */
	largest: number;
}) {
	const { inputs, unit, onChange } = week;
	const [picking, setPicking] = useState(false);
	const modelsId = useId();
	const errorId = useId();
	const budget = useBudgetEntry(inputs.budget, (next) =>
		onChange({ budget: next }),
	);
	const amount = useNumberText({
		value: inputs.amount,
		onNumber: (next) => next !== null && onChange({ amount: next }),
	});
	return (
		<div className="wrap pt-3 pb-5 sm:pt-5">
			<div className="question grid grid-cols-1">
				<LiveSentence
					{...week}
					list={{
						open: picking,
						listId: modelsId,
						onPress: () => setPicking(!picking),
					}}
					amount={amount}
					errorId={errorId}
					budget={budget}
				/>
				<HeldSentence
					inputs={inputs}
					unit={unit}
					amount={largest}
					otherBudget={budget.open}
				/>
			</div>
			{amount.invalid && <EntryError id={errorId}>Enter an amount</EntryError>}
			{budget.open && budget.field.invalid && (
				<EntryError id={budget.errorId}>Enter a budget</EntryError>
			)}
			{picking && (
				<WeekModels id={modelsId} inputs={inputs} onChange={onChange} />
			)}
		</div>
	);
}

/** Says what a field in the question takes, when its text isn't that. */
function EntryError({ id, children }: { id: string; children: string }) {
	return (
		<p id={id} role="alert" className="mt-2 text-16md font-bold">
			{children} {ENTRY_RANGE_WORDS}.
		</p>
	);
}

/** A phone gives each phrase a line, so that no font can break one elsewhere. */
const PHRASE = "block sm:inline-block";
/** There, several models wrap beside "of", which else had a line of its own. */
const BESIDE_OF =
	"max-sm:inline-block max-sm:max-w-[calc(100%-1.6em)] max-sm:align-top";

/** The question around its words, each of which carries the mark after it. */
function Sentence({
	unit,
	held = false,
	words: { models, amount, counted, effort, budget },
}: {
	unit: WeekUnit;
	/** Whether it only keeps room, unseen. */
	held?: boolean;
	words: Record<
		"models" | "amount" | "counted" | "effort" | "budget",
		ReactNode
	>;
}) {
	return (
		<div
			aria-hidden={held || undefined}
			className={cn("[grid-area:1/1]", held && "invisible")}
		>
			<span className={PHRASE}>Which AI plan covers a week</span>{" "}
			<span className={PHRASE}>
				of <span className={BESIDE_OF}>{models}</span>
			</span>{" "}
			<span className={PHRASE}>
				{unit === "apiUsd" ? "worth" : "doing"} {amount} {counted}
			</span>{" "}
			{unit !== "apiUsd" && <span className={PHRASE}>{effort}</span>}{" "}
			<span className={PHRASE}>{budget}</span>
		</div>
	);
}

function LiveSentence({
	inputs,
	unit,
	onChange,
	onUnitChange,
	list,
	amount,
	errorId,
	budget,
}: WeekEdits & {
	/** The list of models under the question, and how to open it. */
	list: { open: boolean; listId: string; onPress: () => void };
	amount: NumberText;
	errorId: string;
	budget: BudgetEntry;
}) {
	const words = {
		models: <ModelsWord text={modelsPhrase(inputs)} {...list} />,
		amount: (
			<AmountField
				dollars={unit === "apiUsd"}
				label={unit === "apiUsd" ? "Dollars a week" : "Tasks a week"}
				field={amount}
				errorId={errorId}
			/>
		),
		counted: <UnitSelect unit={unit} onChange={onUnitChange} />,
		effort: (
			<EffortSelect
				effort={inputs.effort}
				onChange={(effort) => onChange({ effort })}
			/>
		),
		budget: <BudgetWords budget={inputs.budget} entry={budget} />,
	};
	return <Sentence unit={unit} words={words} />;
}

/**
 * The same sentence with the largest amount the strip reaches, unseen in the
 * question's place. It keeps the question's height, so the strip under it
 * holds still while dragging it makes the number longer.
 */
function HeldSentence({
	inputs,
	unit,
	amount,
	otherBudget,
}: Pick<WeekEdits, "inputs" | "unit"> & {
	amount: number;
	/** Whether the budget is typed into its own field. */
	otherBudget: boolean;
}) {
	const dollars = unit === "apiUsd";
	const words = {
		models: <HeldWord text={modelsPhrase(inputs)} />,
		amount: <HeldWord text={`${dollars ? "$" : ""}${amount}`} />,
		counted: <HeldWord text={`${unitPhrase(unit)}${dollars ? "," : ""}`} />,
		effort: <HeldWord text={`${effortPhrase(inputs.effort)},`} />,
		budget: <HeldBudget budget={inputs.budget} other={otherBudget} />,
	};
	return <Sentence unit={unit} words={words} held />;
}
