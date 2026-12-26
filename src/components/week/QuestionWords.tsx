import { REASONING_LEVELS, type ReasoningLevel } from "#/domain/enums";
import { BENCHMARK_GROUPS } from "#/lib/benchmarks";
import { ENTRY_RANGE } from "#/lib/numberEntry";
import { budgetPhrase, effortPhrase, unitPhrase } from "#/lib/questionCopy";
import type { WeekUnit } from "#/lib/weekUnit";
import { InlineSelect } from "../InlineSelect";
import type { NumberText } from "./useNumberText";

/** Budgets to choose from, near the prices plans are sold at. */
const BUDGETS = [10, 20, 30, 50, 100, 200, 300, 500];
const NO_BUDGET = "none";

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

/** The week's amount, typed straight into the sentence in a field as wide as
 * its digits. */
export function AmountField({
	dollars,
	field: { text, invalid, onChange },
	errorId,
}: {
	/** Whether the amount is dollars rather than tasks. */
	dollars: boolean;
	field: NumberText;
	errorId: string;
}) {
	return (
		<label className="group/word handle inline-flex has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-fg">
			{dollars && "$"}
			<span className="grid tabular-nums *:[grid-area:1/1]">
				{/* Unseen, it makes the field as wide as the digits over it. */}
				<span aria-hidden="true" className="invisible">
					{text || "0"}
				</span>
				<input
					type="number"
					inputMode="decimal"
					min={ENTRY_RANGE.minimum}
					max={ENTRY_RANGE.maximum}
					step="any"
					aria-label={dollars ? "Dollars a week" : "Tasks a week"}
					aria-invalid={invalid || undefined}
					aria-describedby={invalid ? errorId : undefined}
					value={text}
					onChange={onChange}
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

/** The most the plan may cost. A link's own amount joins the ones on offer. */
export function BudgetSelect({
	budget,
	onChange,
}: {
	budget: number | null;
	onChange: (budget: number | undefined) => void;
}) {
	const budgets =
		budget === null || BUDGETS.includes(budget)
			? BUDGETS
			: [...BUDGETS, budget].sort((a, b) => a - b);
	return (
		<InlineSelect
			label="Monthly budget"
			text={budgetPhrase(budget)}
			end="?"
			value={budget === null ? NO_BUDGET : String(budget)}
			onChange={(value) =>
				onChange(value === NO_BUDGET ? undefined : Number(value))
			}
		>
			<option value={NO_BUDGET}>{budgetPhrase(null)}</option>
			{budgets.map((usd) => (
				<option key={usd} value={usd}>
					{budgetPhrase(usd)}
				</option>
			))}
		</InlineSelect>
	);
}
