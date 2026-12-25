import { type Ref, useId, useRef, useState } from "react";
import type { FamilyId } from "#/domain/model";
import { familyName } from "#/lib/families";
import {
	type FitInputs,
	type FitSearch,
	FRONTIER_FIT_FAMILIES,
	modelToggle,
	MORE_FIT_FAMILIES,
} from "#/lib/fit";
import { QuizOption } from "./QuizOption";

const OPTION_GRID =
	"grid max-w-[56rem] grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

type PickerProps = {
	inputs: FitInputs;
	onChange: (patch: Partial<FitSearch>) => void;
};

/**
 * The models to pick from: frontier ones and Any flagship, with every other
 * covered model behind "More models". While that list is closed, the models
 * picked from it stay in sight beside the frontier ones.
 */
export function FamilyPicker({ inputs, onChange }: PickerProps) {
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
			<div className={OPTION_GRID}>
				<FamilyOptions
					families={FRONTIER_FIT_FAMILIES}
					inputs={inputs}
					onChange={onChange}
				/>
				{!open && (
					<FamilyOptions
						families={pickedMore(inputs)}
						inputs={inputs}
						onChange={unpickClosed}
					/>
				)}
				<QuizOption
					label="Any flagship"
					on={inputs.any}
					onClick={() => onChange({ any: !inputs.any })}
				/>
				<MoreModelsButton
					ref={moreButton}
					open={open}
					controls={moreId}
					onClick={() => setOpen(!open)}
				/>
			</div>
			{open && (
				<fieldset id={moreId} aria-label="More models" className={OPTION_GRID}>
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

function isPicked({ any, models }: FitInputs, family: FamilyId): boolean {
	return !any && models.includes(family);
}

function pickedMore(inputs: FitInputs): FamilyId[] {
	return MORE_FIT_FAMILIES.filter((family) => isPicked(inputs, family));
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
		<QuizOption
			key={family}
			label={familyName(family)}
			on={isPicked(inputs, family)}
			onClick={() => pick(family)}
		/>
	));
}

/** Opens and closes the rest of the models, in the last cell of the grid. */
function MoreModelsButton({
	ref,
	open,
	controls,
	onClick,
}: {
	ref: Ref<HTMLButtonElement>;
	open: boolean;
	controls: string;
	onClick: () => void;
}) {
	return (
		<button
			ref={ref}
			type="button"
			aria-expanded={open}
			aria-controls={open ? controls : undefined}
			onClick={onClick}
			className="group flex min-h-11 items-center gap-2.5 rounded-sm px-3 text-left text-14md text-muted transition-colors hover:text-fg"
		>
			<svg
				aria-hidden="true"
				width={14}
				height={14}
				viewBox="0 0 14 14"
				className="shrink-0 transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none"
			>
				<path
					d="m3 5 4 4 4-4"
					fill="none"
					stroke="currentColor"
					strokeWidth={1.5}
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
			</svg>
			More models
		</button>
	);
}
