import { type RefObject, useId, useRef, useState } from "react";
import type { FamilyId } from "#/domain/model";
import { familyName, FRONTIER_FAMILIES, goesBy } from "#/lib/families";
import {
	ANY_FAMILIES,
	modelsFound,
	modelsPatch,
	modelToggled,
	MORE_FIT_FAMILIES,
	sharedPatch,
} from "#/lib/fit";
import { allModelNames } from "#/lib/questionCopy";
import { sameMembers } from "#/lib/selections";
import type { Comparison } from "../page/useComparison";
import { Announced } from "../week/Announced";
import { ShareFields } from "../week/ShareFields";
import { BoardTitle } from "./BoardTitle";
import { ClearButton } from "./ClearButton";
import { Toggle } from "./Toggle";

type BoardProps = { comparison: Comparison };

/** Chooses the models that run the week. A pick here has the charts draw them
 * too, where a link had them draw others. */
export function FamilyBoard({
	comparison,
	headingId,
}: BoardProps & {
	/** The ID of the list's heading, unless a dialog names the list. */
	headingId?: string;
}) {
	const { week, pickModels } = comparison;
	return (
		<>
			<div className="board-head">
				<BoardTitle id={headingId}>Models</BoardTitle>
				<BackToFlagships comparison={comparison} />
			</div>
			<div className="board-state">
				<ModelUse comparison={comparison} />
				<ClearButton
					list="models"
					isEmpty={week.inputs.models.length === 0}
					onClear={() => pickModels(modelsPatch([]))}
				/>
			</div>
			<ModelLists comparison={comparison} />
		</>
	);
}

/** Whether any one of the picked models may run the whole week, or they all
 * have a part in it. */
function ModelUse({ comparison: { week, pickModels } }: BoardProps) {
	const { models, split } = week.inputs;
	if (models.length === 0) return <p>Pick at least one.</p>;
	if (models.length === 1) return <p>It runs all of your week.</p>;
	return (
		<fieldset aria-label="How you use the models" className="toggle-pair">
			<Toggle
				on={!split}
				isIdle={!split}
				onPress={() => {
					if (split) pickModels(modelsPatch(models));
				}}
			>
				Any one will do
			</Toggle>
			<Toggle
				on={split}
				isIdle={split}
				onPress={() => {
					if (!split) pickModels(sharedPatch(models));
				}}
			>
				I use them all
			</Toggle>
		</fieldset>
	);
}

/** The newest models and the picked ones, and the others behind a button. */
function ModelLists({ comparison }: BoardProps) {
	const { inputs, change } = comparison.week;
	const [isOpen, setOpen] = useState(false);
	const moreId = useId();
	const moreButton = useRef<HTMLButtonElement>(null);
	return (
		<>
			<div className="toggles pt-3.5">
				<ModelToggles families={FRONTIER_FAMILIES} comparison={comparison} />
				{!isOpen && (
					<PickedExtras comparison={comparison} moreButton={moreButton} />
				)}
			</div>
			{inputs.split && <ShareFields inputs={inputs} onChange={change} />}
			<button
				ref={moreButton}
				type="button"
				aria-expanded={isOpen}
				aria-controls={isOpen ? moreId : undefined}
				onClick={() => setOpen(!isOpen)}
				className="action my-2.5"
			>
				{isOpen ? "Fewer models" : `${MORE_FIT_FAMILIES.length} more models`}
			</button>
			{isOpen && <MoreModels id={moreId} comparison={comparison} />}
		</>
	);
}

/** What a search says beside the buttons it leaves: which of the newest models
 * go by its words, since those stand above the field, or that none does. */
function searchNote(words: string, found: number): string {
	if (words.trim() === "") return "";
	const above = FRONTIER_FAMILIES.filter((family) => goesBy(family, words));
	if (above.length > 0)
		return `${allModelNames(above)} ${above.length > 1 ? "are" : "is"} listed above.`;
	return found === 0 ? "No model goes by that name." : "";
}

/** The older models by name, and a field that finds one of them. */
function MoreModels({ id, comparison }: BoardProps & { id: string }) {
	const [words, setWords] = useState("");
	const found = modelsFound(words);
	const count = found.length > 0 ? `${found.length} found. ` : "";
	const note = searchNote(words, found.length);
	return (
		<fieldset id={id} aria-label="More models">
			<label className="flex items-center gap-2.5 pb-2.5 font-bold">
				Find a model
				<input
					type="search"
					value={words}
					onChange={(event) => setWords(event.target.value)}
					className="entry-box min-w-0 flex-1 appearance-none"
				/>
			</label>
			<div className="toggles">
				<ModelToggles families={found} comparison={comparison} />
			</div>
			{note && <p className="pt-2">{note}</p>}
			<Announced text={words && count + note} />
		</fieldset>
	);
}

/** Picks the models that the page opened on. Gone while they are picked, so it
 * leaves the focus on the first model, which stays. */
function BackToFlagships({ comparison }: BoardProps) {
	const { inputs } = comparison.week;
	if (!inputs.split && sameMembers(inputs.models, ANY_FAMILIES)) return null;
	return (
		<button
			type="button"
			onClick={({ currentTarget }) => {
				const board = currentTarget.closest("section, dialog");
				board?.querySelector<HTMLElement>(".toggles .toggle")?.focus();
				comparison.pickModels(modelsPatch(ANY_FAMILIES));
			}}
			className="action"
		>
			Back to the flagships
		</button>
	);
}

function ModelToggles({
	families,
	comparison: { week, pickModels },
	beforeDrop,
}: {
	families: readonly FamilyId[];
	comparison: Comparison;
	/** Runs before a model is dropped. */
	beforeDrop?: () => void;
}) {
	const { inputs } = week;
	const picked = new Set(inputs.models);
	return families.map((family) => {
		const isPicked = picked.has(family);
		return (
			<Toggle
				key={family}
				on={isPicked}
				onPress={() => {
					if (isPicked) beforeDrop?.();
					pickModels(modelToggled(inputs, family));
				}}
			>
				{familyName(family)}
			</Toggle>
		);
	});
}

/** The models picked from the longer list, in sight while it is closed.
 * Dropping one takes its button away, so the focus moves to the one that opens
 * the list rather than to the page. */
function PickedExtras({
	comparison,
	moreButton,
}: {
	comparison: Comparison;
	moreButton: RefObject<HTMLButtonElement | null>;
}) {
	const { models } = comparison.week.inputs;
	return (
		<ModelToggles
			families={MORE_FIT_FAMILIES.filter((family) => models.includes(family))}
			comparison={comparison}
			beforeDrop={() => moreButton.current?.focus()}
		/>
	);
}
