import { useId, useRef, useState } from "react";
import type { FamilyId } from "#/domain/model";
import { familyName, FRONTIER_FAMILIES } from "#/lib/families";
import {
	ANY_FAMILIES,
	type FitInputs,
	type FitSearch,
	modelToggle,
	MORE_FIT_FAMILIES,
} from "#/lib/fit";
import { eitherOf } from "#/lib/verdictCopy";
import { OptionButton } from "../OptionButton";
import { ShareFields } from "./ShareFields";

const OPTIONS = "flex flex-wrap gap-2";

type PickerProps = {
	inputs: FitInputs;
	onChange: (patch: Partial<FitSearch>) => void;
};

/** Which models the week runs on, and how it splits between them: a drawer of
 * the box, between it and the shelf. */
export function WeekModels({ id, ...picker }: PickerProps & { id: string }) {
	const { inputs } = picker;
	return (
		<div
			id={id}
			className="week flex flex-col gap-4 border-(length:--edge) border-b-0 border-fg px-3 py-4 text-18md md:px-6"
		>
			<ModelOptions {...picker} />
			{inputs.any ? (
				<p className="max-w-[100ch]">
					Each plan is sized on the flagship it covers for longest:{" "}
					{eitherOf(ANY_FAMILIES.map(familyName))}.
				</p>
			) : (
				inputs.models.length > 1 && <ShareFields {...picker} />
			)}
		</div>
	);
}

/**
 * Any flagship and the frontier models, with every other covered model behind
 * "More models". While that list is closed, the models picked from it stay in
 * sight beside the frontier ones.
 */
function ModelOptions({ inputs, onChange }: PickerProps) {
	const [open, setOpen] = useState(false);
	const moreId = useId();
	const moreButton = useRef<HTMLButtonElement>(null);
	// Unpicking a model while the list is closed removes its button, so focus
	// moves to "More models" rather than dropping to the page.
	function unpickClosed(patch: Partial<FitSearch>) {
		moreButton.current?.focus();
		onChange(patch);
	}
	return (
		<>
			<div className={OPTIONS}>
				<FirstModels
					inputs={inputs}
					onChange={onChange}
					onUnpickMore={open ? null : unpickClosed}
				/>
				<button
					ref={moreButton}
					type="button"
					aria-expanded={open}
					aria-controls={open ? moreId : undefined}
					onClick={() => setOpen(!open)}
					className="action min-h-11 pr-3"
				>
					{open ? "Fewer models" : "More models"}
				</button>
			</div>
			{open && (
				<fieldset id={moreId} aria-label="More models" className={OPTIONS}>
					<FamilyOptions
						families={MORE_FIT_FAMILIES}
						inputs={inputs}
						onChange={onChange}
					/>
				</fieldset>
			)}
		</>
	);
}

/** Any flagship, the frontier models, and the picked ones from the longer
 * list unless it is open and shows them itself. */
function FirstModels({
	inputs,
	onChange,
	onUnpickMore,
}: PickerProps & { onUnpickMore: PickerProps["onChange"] | null }) {
	return (
		<>
			<OptionButton
				label="Any flagship"
				on={inputs.any}
				onClick={() => onChange({ any: !inputs.any })}
			/>
			<FamilyOptions
				families={FRONTIER_FAMILIES}
				inputs={inputs}
				onChange={onChange}
			/>
			{onUnpickMore && (
				<FamilyOptions
					families={MORE_FIT_FAMILIES.filter((f) => isPicked(inputs, f))}
					inputs={inputs}
					onChange={onUnpickMore}
				/>
			)}
		</>
	);
}

function isPicked({ any, models }: FitInputs, family: FamilyId): boolean {
	return !any && models.includes(family);
}

function FamilyOptions({
	families,
	inputs,
	onChange,
}: PickerProps & { families: readonly FamilyId[] }) {
	function pick(family: FamilyId) {
		const patch = modelToggle(inputs, family);
		if (patch) onChange(patch);
	}
	return families.map((family) => (
		<OptionButton
			key={family}
			label={familyName(family)}
			on={isPicked(inputs, family)}
			onClick={() => pick(family)}
		/>
	));
}
