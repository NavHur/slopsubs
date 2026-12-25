import { type ReactNode, useState } from "react";
import type { FamilyId } from "#/domain/model";
import { familyMatches } from "#/lib/families";
import {
	COVERED_FAMILIES,
	FRONTIER_FAMILIES,
	NOTABLE_FAMILIES,
} from "#/lib/view";
import {
	FamilyGroup,
	FrontierTierChips,
	GroupChip,
	type Selection,
} from "./FamilyGroup";
import { ResetButton } from "./ResetButton";
import { ModelSearch } from "./SearchBox";

/** The benchmark on the chart, and the families it scores. A plottable one
 * also has a cost per task at some scored point; an uncosted one has none. */
export type Coverage = {
	benchmarkName: string;
	scored: ReadonlyMap<FamilyId, "plottable" | "uncosted">;
};

export function FamilyList({
	selected,
	filters,
	isDefault,
	coverage,
	onSelect,
	onReset,
	onReveal,
}: {
	selected: readonly FamilyId[];
	/** Controls that narrow what the chart plots, above the model list. */
	filters: ReactNode;
	isDefault: boolean;
	coverage: Coverage;
	onSelect: (families: FamilyId[]) => void;
	onReset: () => void;
	/** Shows this list, when the "/" shortcut is pressed with it hidden. */
	onReveal: () => void;
}) {
	const [query, setQuery] = useState("");
	const selection = { selected, onSelect };
	return (
		<section aria-labelledby="models-heading">
			<h2 id="models-heading" className="sr-only">
				Models
			</h2>
			<SearchRow
				query={query}
				onQueryChange={setQuery}
				isDefault={isDefault}
				onReset={onReset}
				onReveal={onReveal}
			/>
			{filters}
			{query.trim() === "" ? (
				<DefaultGroups selection={selection} coverage={coverage} />
			) : (
				<FamilyGroup
					title="Results"
					families={COVERED_FAMILIES.filter((f) => familyMatches(f, query))}
					selection={selection}
					coverage={coverage}
				/>
			)}
		</section>
	);
}

/** The model search, beside the button that restores the default models. */
function SearchRow({
	query,
	onQueryChange,
	isDefault,
	onReset,
	onReveal,
}: {
	query: string;
	onQueryChange: (query: string) => void;
	isDefault: boolean;
	onReset: () => void;
	onReveal: () => void;
}) {
	return (
		<div className="mb-4 flex items-center gap-3">
			<ModelSearch query={query} onChange={onQueryChange} onReveal={onReveal} />
			<ResetButton disabled={isDefault} onReset={onReset} />
		</div>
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
			<FamilyGroup
				title="Frontier"
				families={FRONTIER_FAMILIES}
				selection={selection}
				coverage={coverage}
				actions={<FrontierTierChips selection={selection} />}
			/>
			<FamilyGroup
				title="Notable"
				families={NOTABLE_FAMILIES}
				selection={selection}
				coverage={coverage}
				actions={
					<GroupChip
						label="All"
						group={NOTABLE_FAMILIES}
						selection={selection}
					/>
				}
			/>
		</>
	);
}
