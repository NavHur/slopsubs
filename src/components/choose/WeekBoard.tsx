import { type CSSProperties, type ReactNode, useId } from "react";
import { REASONING_LEVELS } from "#/domain/enums";
import { BENCHMARK_GROUPS } from "#/lib/benchmarks";
import { effortPhrase, unitPhrase } from "#/lib/questionCopy";
import type { WeekUnit } from "#/lib/weekUnit";
import type { Comparison } from "../page/useComparison";
import { AmountSlider } from "../week/AmountSlider";
import { EntryError } from "../week/EntryError";
import { useNumberText } from "../week/useNumberText";
import { WeekHelp } from "../week/WeekHelp";
import { AmountField } from "./AmountField";
import { BoxedSelect } from "./BoxedSelect";

type Week = Comparison["week"];

/** How much work is in the week, and what it is counted in. */
export function WeekBoard({
	comparison: { week, result, benchmarkName },
}: {
	comparison: Comparison;
}) {
	const { inputs, change } = week;
	const errorId = useId();
	const amount = useNumberText({
		value: inputs.amount,
		onNumber: (next) => next !== null && change({ amount: next }),
	});
	return (
		<section aria-label="Your week" className="week week-board">
			<WeekLine week={week}>
				<AmountField
					dollars={inputs.unit === "apiUsd"}
					field={amount}
					errorId={errorId}
				/>
			</WeekLine>
			{amount.invalid && <EntryError id={errorId}>Enter an amount</EntryError>}
			<AmountSlider
				result={result}
				inputs={inputs}
				benchmarkName={benchmarkName}
				onAmount={(next) => change({ amount: next })}
			/>
			<WeekHelp week={week} />
		</section>
	);
}

/** The amount, and beside it what it counts. */
function WeekLine({ week, children }: { week: Week; children: ReactNode }) {
	const dollars = week.unit === "apiUsd";
	const style: CSSProperties & Record<"--beside", string> = {
		"--beside": dollars ? "9.5rem" : "14.5rem",
	};
	return (
		<div className="week-line" style={style}>
			{children}
			<p className="week-unit">
				{dollars && "of work a week"}
				<UnitSelect unit={week.unit} onChange={week.measureIn} />
				{!dollars && <EffortWords week={week} />}
			</p>
		</div>
	);
}

const UNITS: readonly WeekUnit[] = [
	"apiUsd",
	...BENCHMARK_GROUPS.flatMap(({ ids }) => ids),
];

/** API-priced dollars, or any benchmark's tasks. */
function UnitSelect({
	unit,
	onChange,
}: {
	unit: WeekUnit;
	onChange: (unit: WeekUnit) => void;
}) {
	return (
		<BoxedSelect
			label="What the week is measured in"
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
		</BoxedSelect>
	);
}

/** The effort that a week counted in tasks runs at. */
function EffortWords({ week: { inputs, change } }: { week: Week }) {
	return (
		<span className="flex items-center gap-1.5">
			a week
			<BoxedSelect
				label="Reasoning effort"
				value={inputs.effort}
				onChange={(value) => {
					const next = REASONING_LEVELS.find((level) => level === value);
					if (next) change({ effort: next });
				}}
			>
				{REASONING_LEVELS.map((level) => (
					<option key={level} value={level}>
						{effortPhrase(level)}
					</option>
				))}
			</BoxedSelect>
		</span>
	);
}
