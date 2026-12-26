import type { FamilyId } from "#/domain/model";
import {
	FRONTIER_FAMILIES,
	FRONTIER_TIERS,
	frontierTier,
} from "#/lib/families";
import { allSelected, toggled, toggledGroup } from "#/lib/view";
import type { Coverage } from "./FamilyList";
import { FamilyRow } from "./FamilyRow";
import { Chip } from "./Segmented";

export type Selection = {
	selected: readonly FamilyId[];
	onSelect: (families: FamilyId[]) => void;
};

function noteFor(coverage: Coverage, family: FamilyId): string | undefined {
	const status = coverage.scored.get(family);
	if (status === "plottable") return undefined;
	const missing = status === "uncosted" ? "cost" : "score";
	return `No ${coverage.benchmarkName} ${missing}`;
}

export function FamilyGroup({
	title,
	families,
	selection,
	coverage,
	actions,
}: {
	title: string;
	families: readonly FamilyId[];
	selection: Selection;
	coverage: Coverage;
	actions?: React.ReactNode;
}) {
	const { selected, onSelect } = selection;
	const chosen = new Set(selected);
	return (
		<section aria-label={title} className="mb-3">
			<GroupHeading title={title} actions={actions} />
			{families.length === 0 && (
				<p className="py-1 text-13md text-muted">No model matches.</p>
			)}
			<ul>
				{families.map((family) => (
					<FamilyRow
						key={family}
						family={family}
						on={chosen.has(family)}
						note={noteFor(coverage, family)}
						onToggle={(f) => onSelect(toggled(selected, f))}
					/>
				))}
			</ul>
		</section>
	);
}

/** Selects or clears a whole set of families at once. */
export function GroupChip({
	label,
	group,
	selection,
}: {
	label: string;
	group: readonly FamilyId[];
	selection: Selection;
}) {
	const { selected, onSelect } = selection;
	return (
		<Chip
			label={label}
			on={allSelected(selected, group)}
			onClick={() => onSelect(toggledGroup(selected, group))}
		/>
	);
}

export function FrontierTierChips({ selection }: { selection: Selection }) {
	return FRONTIER_TIERS.map((tier) => {
		const group = FRONTIER_FAMILIES.filter((f) => frontierTier(f) === tier);
		if (group.length === 0) return null;
		return (
			<GroupChip key={tier} label={tier} group={group} selection={selection} />
		);
	});
}

function GroupHeading({
	title,
	actions,
}: {
	title: string;
	actions: React.ReactNode;
}) {
	return (
		<div className="mb-1 flex items-baseline justify-between gap-2">
			<h3 className="text-12md font-medium text-subtle">{title}</h3>
			{actions && <div className="flex gap-x-2.5">{actions}</div>}
		</div>
	);
}
