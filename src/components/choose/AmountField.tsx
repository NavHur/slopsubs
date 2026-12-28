import { cn } from "cn";
import type { CSSProperties } from "react";
import { ENTRY_RANGE } from "#/lib/numberEntry";
import type { NumberText } from "../week/useNumberText";

/** What one digit takes of the line, and a dollar sign, in ems. */
const DIGIT_EMS = 0.47;

/** Unseen, it makes the field as wide as its digits. With none told, it is an
 * underlined gap, two digits longer than the last text told. */
function DigitsRoom({
	text,
	knownLength,
}: {
	text: string;
	knownLength: number;
}) {
	return (
		<span aria-hidden="true" className={cn(text && "invisible")}>
			{text || "\u00A0".repeat(3 * (knownLength + 2))}
		</span>
	);
}

/** The week's own figure, as large as the line takes it and as wide as its
 * digits. */
export function AmountField({
	dollars,
	field: { text, knownLength, invalid, onInput },
	errorId,
}: {
	/** Whether the amount is dollars rather than tasks. */
	dollars: boolean;
	field: NumberText;
	errorId: string;
}) {
	const letters = Math.max(1, (text.length || knownLength) + Number(dollars));
	const style: CSSProperties & Record<"--ems", number> = {
		"--ems": letters * DIGIT_EMS,
	};
	return (
		<label className="amount display" style={style}>
			{dollars && "$"}
			<span className="amount-digits">
				<DigitsRoom text={text} knownLength={knownLength} />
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
					onInput={onInput}
					className="no-spin"
				/>
			</span>
		</label>
	);
}
