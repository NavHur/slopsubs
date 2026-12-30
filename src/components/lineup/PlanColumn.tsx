import { useRef } from "react";
import type { FamilyId, PlanId } from "#/domain/model";
import type { PlanValue } from "#/domain/value";
import {
	columnFacts,
	columnVerdict,
	type Fact,
	modelToAdd,
} from "#/lib/columnCopy";
import { familyName } from "#/lib/families";
import { modelToggled } from "#/lib/fit";
import { type Column, type Heights, isEstimate } from "#/lib/lineup";
import { markedPrice } from "#/lib/verdictCopy";
import { ListOpener } from "../choose/ListOpener";
import { Toggle } from "../choose/Toggle";
import { ANSWER_ID } from "../page/anchors";
import type { Comparison } from "../page/useComparison";
import { PriceTag } from "./PriceTag";
import { RemoveButton } from "./RemoveButton";
import { Stage } from "./Stage";

/** One compared plan: its box, what it costs, and how it does on the week. */
export function PlanColumn({
	column,
	value,
	heights,
	isNamed,
	comparison,
}: {
	column: Column;
	value: PlanValue;
	heights: Heights;
	/** Whether the answer names it. */
	isNamed: boolean;
	comparison: Comparison;
}) {
	const { plan } = column;
	const { week, result, pickModels } = comparison;
	const { inputs } = week;
	const name = useRef<HTMLHeadingElement>(null);
	const verdict = columnVerdict(column, result, inputs);
	const family = modelToAdd(column, value, inputs);
	return (
		<li className="column">
			<Stage
				ref={name}
				name={plan.label}
				heights={heights}
				isEstimated={isEstimate(column)}
			/>
			<div className="under band">
				<PriceTag amount={markedPrice(plan)} isNamed={isNamed} />
				{verdict && <p className="column-verdict">{verdict}</p>}
				<Facts facts={columnFacts(column, value, inputs)} />
				{family && (
					<AddModel
						family={family}
						label={plan.label}
						onAdd={() => {
							name.current?.focus({ preventScroll: true });
							pickModels(modelToggled(inputs, family));
						}}
					/>
				)}
				<Actions id={plan.id} label={plan.label} comparison={comparison} />
			</div>
		</li>
	);
}

function Facts({ facts }: { facts: readonly Fact[] }) {
	if (facts.length === 0) return null;
	return (
		<ul className="column-facts">
			{facts.map(({ before, figure, after }) => (
				<li key={before + figure + after}>
					{before}
					<b>{figure}</b>
					{after}
				</li>
			))}
		</ul>
	);
}

/** Adds a model to the week for a plan that runs none of the picked ones. */
function AddModel({
	family,
	label,
	onAdd,
}: {
	family: FamilyId;
	/** The plan's. */
	label: string;
	onAdd: () => void;
}) {
	return (
		<p className="column-add">
			<button type="button" className="toggle" onClick={onAdd}>
				Add {familyName(family)}
				<span className="sr-only"> to {label}</span>
			</button>
		</p>
	);
}

/** Leaves the focus on the answer if the pressed button went with its column:
 * the page's own picks may hold a plan only while it is paid for. */
function keepFocus(button: HTMLElement) {
	requestAnimationFrame(() => {
		if (!button.isConnected) document.getElementById(ANSWER_ID)?.focus();
	});
}

/** Puts another plan in its place, takes it out, or says that the visitor pays
 * for it. */
function Actions({
	id,
	label,
	comparison: { week, choice, lists },
}: {
	id: PlanId;
	label: string;
	comparison: Comparison;
}) {
	const isOwned = week.inputs.have === id;
	return (
		<div className="column-actions">
			<ListOpener
				onOpen={() => lists.showInPlaceOf(id)}
				className="action swap min-h-8"
			>
				Swap<span className="sr-only"> {label}</span>
			</ListOpener>
			<RemoveButton name={label} onRemove={() => choice.toggle(id)} />
			<Toggle
				on={isOwned}
				onPress={(button) => {
					week.change({ have: isOwned ? undefined : id });
					keepFocus(button);
				}}
			>
				I pay for this<span className="sr-only">, {label}</span>
			</Toggle>
		</div>
	);
}
