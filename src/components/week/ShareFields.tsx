import { useId } from "react";
import type { FamilyId } from "#/domain/model";
import { familyName } from "#/lib/families";
import {
	type FitInputs,
	type FitSearch,
	modelWeight,
	shareSet,
} from "#/lib/fit";
import { ENTRY_RANGE, ENTRY_RANGE_WORDS } from "#/lib/numberEntry";
import { formatShare } from "#/lib/weekCopy";
import { useNumberText } from "./useNumberText";

/** "Counted as Opus 5.5 40%, Fable 5.2 60%" when the fields add up to half a
 * point or more off 100%. */
function countedSplit(inputs: FitInputs): string | null {
	const weights = inputs.models.map((f) => modelWeight(inputs, f));
	const total = weights.reduce((sum, w) => sum + w, 0);
	if (Math.abs(total - 100) < 0.5) return null;
	const parts = inputs.models.map(
		(f, i) => `${familyName(f)} ${formatShare(weights[i] / total)}`,
	);
	return `Counted as ${parts.join(", ")}.`;
}

/** Each model's part of the week, as weights scaled to add up to 100%. */
export function ShareFields({
	inputs,
	onChange,
}: {
	inputs: FitInputs;
	onChange: (patch: Partial<FitSearch>) => void;
}) {
	const counted = countedSplit(inputs);
	return (
		<fieldset className="mt-4">
			<legend className="mb-1.5">Share of your week</legend>
			<div className="flex w-fit flex-col gap-2">
				{inputs.models.map((family) => (
					<ShareField
						key={family}
						family={family}
						share={inputs.weights[family] ?? null}
						placeholder={String(Math.round(modelWeight(inputs, family)))}
						onShare={(share) =>
							onChange({ weights: shareSet(inputs.weights, family, share) })
						}
					/>
				))}
			</div>
			{counted && <p className="mt-2">{counted}</p>}
		</fieldset>
	);
}

function ShareField({
	family,
	share,
	placeholder,
	onShare,
}: {
	family: FamilyId;
	share: number | null;
	placeholder: string;
	onShare: (share: number | null) => void;
}) {
	const errorId = useId();
	const { text, invalid, onInput } = useNumberText({
		value: share,
		onNumber: onShare,
		clears: true,
	});
	return (
		<div>
			<label className="grid grid-cols-[1fr_auto_auto] items-center gap-x-2.5 font-bold">
				{familyName(family)}
				<input
					type="number"
					inputMode="decimal"
					min={ENTRY_RANGE.minimum}
					max={ENTRY_RANGE.maximum}
					step="any"
					placeholder={placeholder}
					aria-invalid={invalid || undefined}
					aria-describedby={invalid ? errorId : undefined}
					value={text}
					onInput={onInput}
					className="entry-box w-22 no-spin tabular-nums placeholder:text-fg placeholder:opacity-100"
				/>
				%
			</label>
			{invalid && (
				<p id={errorId} role="alert" className="mt-1 font-bold">
					Enter a share {ENTRY_RANGE_WORDS} percent.
				</p>
			)}
		</div>
	);
}
