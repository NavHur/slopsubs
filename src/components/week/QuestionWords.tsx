import { cn } from "cn";
import type { FocusEventHandler, Ref } from "react";
import { REASONING_LEVELS, type ReasoningLevel } from "#/domain/enums";
import { BENCHMARK_GROUPS } from "#/lib/benchmarks";
import { ENTRY_RANGE } from "#/lib/numberEntry";
import {
	BUDGETS,
	budgetPhrase,
	effortPhrase,
	unitPhrase,
} from "#/lib/questionCopy";
import type { WeekUnit } from "#/lib/weekUnit";
import { InlineSelect } from "../InlineSelect";
import type { NumberText } from "./useNumberText";

const NO_BUDGET = "none";
const OTHER_BUDGET = "other";

/** Spaces about as wide as this many digits. */
function gap(digits: number): string {
	return "\u00A0".repeat(3 * digits);
}

/** The week's models, which open the list of them under the question. */
export function ModelsWord({
	text,
	open,
	listId,
	onPress,
}: {
	text: string;
	open: boolean;
	listId: string;
	onPress: () => void;
}) {
	return (
		<button
			type="button"
			aria-expanded={open}
			aria-controls={open ? listId : undefined}
			onClick={onPress}
			className="handle cursor-pointer text-left"
		>
			{text}
		</button>
	);
}

/** An amount typed straight into the sentence, in a field as wide as its digits
 * until the line has no more room. */
export function AmountField({
	dollars,
	label,
	field: { text, knownLength, invalid, onInput },
	errorId,
	...events
}: {
	/** Whether the amount is dollars rather than tasks. */
	dollars: boolean;
	label: string;
	field: NumberText;
	errorId: string;
	ref?: Ref<HTMLInputElement>;
	onBlur?: FocusEventHandler<HTMLInputElement>;
}) {
	return (
		<label className="group/word handle inline-flex max-w-full min-w-0 has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-fg">
			{dollars && "$"}
			<span className="grid min-w-0 grid-cols-[minmax(0,auto)] tabular-nums *:[grid-area:1/1]">
				{/* Unseen, it makes the field as wide as its digits. With none told, it
				    is an underlined gap, two digits longer than the last text told. */}
				<span
					aria-hidden="true"
					className={cn("overflow-hidden", text && "invisible")}
				>
					{text || gap(knownLength + 2)}
				</span>
				<input
					{...events}
					type="number"
					inputMode="decimal"
					min={ENTRY_RANGE.minimum}
					max={ENTRY_RANGE.maximum}
					step="any"
					aria-label={label}
					aria-invalid={invalid || undefined}
					aria-describedby={invalid ? errorId : undefined}
					value={text}
					onInput={onInput}
					className="handle no-spin w-0 min-w-full bg-transparent outline-none group-hover/word:decoration-[0.2em]"
				/>
			</span>
		</label>
	);
}

const UNITS: readonly WeekUnit[] = [
	"apiUsd",
	...BENCHMARK_GROUPS.flatMap(({ ids }) => ids),
];

/** API-priced dollars, or any benchmark's tasks. */
export function UnitSelect({
	unit,
	onChange,
}: {
	unit: WeekUnit;
	onChange: (unit: WeekUnit) => void;
}) {
	return (
		<InlineSelect
			label="What the week is measured in"
			text={unitPhrase(unit)}
			end={unit === "apiUsd" ? "," : ""}
			value={unit}
			onChange={(value) => {
				const next = UNITS.find((u) => u === value);
				if (next) onChange(next);
			}}
		>
			<option value="apiUsd">{unitPhrase("apiUsd")}</option>
			{BENCHMARK_GROUPS.map(({ source, ids }) => (
				<optgroup key={source} label={source}>
					{ids.map((id) => (
						<option key={id} value={id}>
							{unitPhrase(id)}
						</option>
					))}
				</optgroup>
			))}
		</InlineSelect>
	);
}

/** The effort a week counted in tasks runs at. */
export function EffortSelect({
	effort,
	onChange,
}: {
	effort: ReasoningLevel;
	onChange: (effort: ReasoningLevel) => void;
}) {
	return (
		<InlineSelect
			label="Reasoning effort"
			text={effortPhrase(effort)}
			end=","
			value={effort}
			onChange={(value) => {
				const next = REASONING_LEVELS.find((level) => level === value);
				if (next) onChange(next);
			}}
		>
			{REASONING_LEVELS.map((level) => (
				<option key={level} value={level}>
					{effortPhrase(level)}
				</option>
			))}
		</InlineSelect>
	);
}

/** How the budget's word reads: the choice itself, or the words that lead into
 * the field for another amount, which carries the question mark. */
function budgetWord(budget: number | null, other: boolean) {
	if (other) return { text: "for up to", end: "", value: OTHER_BUDGET };
	const value = budget === null ? NO_BUDGET : String(budget);
	return { text: budgetPhrase(budget), end: "?", value };
}

/** The most the plan may cost: one of the amounts on offer, or another, typed
 * into a field beside it. */
export function BudgetSelect({
	budget,
	other,
	onOther,
	onChange,
}: {
	budget: number | null;
	other: boolean;
	onOther: () => void;
	onChange: (budget: number | undefined) => void;
}) {
	function choose(value: string) {
		if (value === OTHER_BUDGET) onOther();
		else onChange(value === NO_BUDGET ? undefined : Number(value));
	}
	return (
		<InlineSelect
			label="Monthly budget"
			{...budgetWord(budget, other)}
			onChange={choose}
		>
			<option value={NO_BUDGET}>{budgetPhrase(null)}</option>
			{BUDGETS.map((usd) => (
				<option key={usd} value={usd}>
					{budgetPhrase(usd)}
				</option>
			))}
			<option value={OTHER_BUDGET}>for up to another amount</option>
		</InlineSelect>
	);
}
