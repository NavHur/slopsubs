import { useRef } from "react";
import type { FamilyId } from "#/domain/model";
import { familyName } from "#/lib/families";
import { type FitInputs, modelToggled, modelWeight } from "#/lib/fit";
import { formatShare } from "#/lib/weekCopy";
import type { Comparison } from "../page/useComparison";
import { ListOpener } from "./ListOpener";

/** The most models that the strip names before it counts them. */
const MAX_NAMED = 10;

function leadWords({ models, split }: FitInputs): string {
	if (models.length === 0) return "on no model yet";
	if (models.length === 1) return "on";
	return split ? "shared by" : "on any one of";
}

/** Each model's part of the week in percent, while they share it. */
function shareOf(inputs: FitInputs, family: FamilyId): string | null {
	if (!inputs.split) return null;
	const weights = inputs.models.map((each) => modelWeight(inputs, each));
	const total = weights.reduce((sum, weight) => sum + weight, 0);
	return formatShare(modelWeight(inputs, family) / total);
}

/** The picked models, each with a way to drop it, and the way to the others. */
export function WeekModels({
	comparison: { week, pickModels, lists },
}: {
	comparison: Comparison;
}) {
	const { inputs } = week;
	const strip = useRef<HTMLDivElement>(null);
	const named = inputs.models.slice(0, MAX_NAMED);
	const others = inputs.models.length - named.length;
	return (
		<div ref={strip} className="model-strip">
			<b>{leadWords(inputs)}</b>
			{named.map((family) => (
				<PickedModel
					key={family}
					name={familyName(family)}
					share={shareOf(inputs, family)}
					onDrop={() => {
						// The button goes, so the way to the list takes the focus.
						strip.current
							?.querySelector<HTMLElement>("[aria-haspopup]")
							?.focus();
						pickModels(modelToggled(inputs, family));
					}}
				/>
			))}
			{others > 0 && <b>and {others} more</b>}
			<ListOpener
				onOpen={() => lists.show("models")}
				className="action min-h-8"
			>
				Choose models
			</ListOpener>
		</div>
	);
}

function PickedModel({
	name,
	share,
	onDrop,
}: {
	name: string;
	share: string | null;
	onDrop: () => void;
}) {
	return (
		<button type="button" onClick={onDrop} className="toggle picked-model">
			<span className="sr-only">Drop </span>
			{name}
			{share && <span className="font-medium"> {share}</span>}
			<span aria-hidden="true"> ×</span>
		</button>
	);
}
