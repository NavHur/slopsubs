import { useId, useState } from "react";
import { REASONING_LEVELS } from "#/domain/enums";
import type { Coverage } from "#/lib/coverage";
import {
	COVERED_FAMILIES,
	familyMatches,
	FRONTIER_FAMILIES,
	FRONTIER_TIERS,
	frontierTier,
	NOTABLE_FAMILIES,
} from "#/lib/families";
import { effortLabel } from "#/lib/questionCopy";
import { type ReasoningLevel, toggled } from "#/lib/view";
import { OptionButton } from "../OptionButton";
import { ModelGroup, type Selection, WholeGroup } from "./FamilyGroup";

/** Which models the charts draw, and at which reasoning efforts. */
export function ModelPicker({
	selection,
	hiddenEfforts,
	onHideEfforts,
	coverage,
	onReset,
}: {
	selection: Selection;
	hiddenEfforts: readonly ReasoningLevel[];
	onHideEfforts: (hidden: ReasoningLevel[]) => void;
	coverage: Coverage;
	/** Restores the default models and efforts; null when they are picked. */
	onReset: (() => void) | null;
}) {
	const [query, setQuery] = useState("");
	return (
		<>
			<ModelSearch query={query} onChange={setQuery} />
			<button
				type="button"
				// Disabling it would drop the focus it was just pressed with.
				aria-disabled={!onReset}
				onClick={onReset ?? undefined}
				className="action min-h-11 text-15md"
			>
				Reset to the default models
			</button>
			<EffortFilter hidden={hiddenEfforts} onChange={onHideEfforts} />
			{query.trim() === "" ? (
				<DefaultGroups selection={selection} coverage={coverage} />
			) : (
				<ModelGroup
					title="Results"
					families={COVERED_FAMILIES.filter((f) => familyMatches(f, query))}
					selection={selection}
					coverage={coverage}
				/>
			)}
		</>
	);
}

function ModelSearch({
	query,
	onChange,
}: {
	query: string;
	onChange: (query: string) => void;
}) {
	return (
		<input
			type="search"
			value={query}
			onChange={(event) => onChange(event.target.value)}
			onKeyDown={(event) => {
				if (event.key !== "Escape" || query === "") return;
				// Clears the search first; a second Escape closes the lists.
				event.preventDefault();
				event.stopPropagation();
				onChange("");
			}}
			placeholder="Find a model or lab"
			aria-label="Find a model or lab"
			className="min-h-11 w-full border-2 border-fg bg-transparent px-3 text-16md placeholder:text-muted"
		/>
	);
}

/** The reasoning efforts whose points the charts draw. */
function EffortFilter({
	hidden,
	onChange,
}: {
	hidden: readonly ReasoningLevel[];
	onChange: (hidden: ReasoningLevel[]) => void;
}) {
	const headingId = useId();
	function toggle(level: ReasoningLevel) {
		const next = toggled(hidden, level);
		onChange(REASONING_LEVELS.filter((l) => next.includes(l)));
	}
	return (
		<fieldset aria-labelledby={headingId} className="mt-2 mb-5">
			<h3 id={headingId} className="mb-1.5 text-16md font-black">
				Reasoning effort
			</h3>
			<div className="flex flex-wrap gap-1.5">
				{REASONING_LEVELS.map((level) => (
					<OptionButton
						key={level}
						label={effortLabel(level)}
						on={!hidden.includes(level)}
						onClick={() => toggle(level)}
						compact
					/>
				))}
			</div>
		</fieldset>
	);
}

/** The lists shown while nothing is searched for. */
function DefaultGroups({
	selection,
	coverage,
}: {
	selection: Selection;
	coverage: Coverage;
}) {
	return (
		<>
			<ModelGroup
				title="Frontier"
				families={FRONTIER_FAMILIES}
				selection={selection}
				coverage={coverage}
				actions={FRONTIER_TIERS.map((tier) => (
					<WholeGroup
						key={tier}
						label={tier}
						group={FRONTIER_FAMILIES.filter((f) => frontierTier(f) === tier)}
						selection={selection}
					/>
				))}
			/>
			<ModelGroup
				title="Notable"
				families={NOTABLE_FAMILIES}
				selection={selection}
				coverage={coverage}
				actions={
					<WholeGroup
						label="All"
						group={NOTABLE_FAMILIES}
						selection={selection}
					/>
				}
			/>
		</>
	);
}
