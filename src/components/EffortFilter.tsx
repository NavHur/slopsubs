import { useId, useState } from "react";
import { REASONING_LEVELS } from "#/domain/enums";
import { effortLabel } from "#/lib/questionCopy";
import { toggled } from "#/lib/selections";
import {
	type ChartView,
	hiddenReasoning,
	type ReasoningLevel,
} from "#/lib/view";
import { OptionButton } from "./OptionButton";

/** The reasoning efforts whose points the charts draw. The button for them
 * stands among a chart's options, and they open in a row under those. */
export function EffortFilter({
	view,
	onViewChange,
}: {
	view: ChartView;
	onViewChange: (patch: Partial<ChartView>) => void;
}) {
	const [isOpen, setOpen] = useState(false);
	const listId = useId();
	const hidden = hiddenReasoning(view);
	return (
		<>
			<button
				type="button"
				aria-expanded={isOpen}
				aria-controls={isOpen ? listId : undefined}
				onClick={() => setOpen(!isOpen)}
				className="action min-h-11 text-17md sm:text-18md"
			>
				Reasoning efforts
				{hidden.length > 0 && ` (${hidden.length} hidden)`}
			</button>
			{isOpen && (
				<fieldset
					id={listId}
					aria-label="Reasoning efforts on the charts"
					className="order-last flex basis-full flex-wrap gap-1.5 pt-1 pb-2"
				>
					<EffortButtons
						hidden={hidden}
						onChange={(hideReasoning) => onViewChange({ hideReasoning })}
					/>
				</fieldset>
			)}
		</>
	);
}

function EffortButtons({
	hidden,
	onChange,
}: {
	hidden: readonly ReasoningLevel[];
	onChange: (hidden: ReasoningLevel[]) => void;
}) {
	return REASONING_LEVELS.map((level) => (
		<OptionButton
			key={level}
			label={effortLabel(level)}
			on={!hidden.includes(level)}
			onClick={() => {
				const next = toggled(hidden, level);
				onChange(REASONING_LEVELS.filter((each) => next.includes(each)));
			}}
		/>
	));
}
