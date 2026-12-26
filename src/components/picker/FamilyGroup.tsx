import { use } from "react";
import type { ReactNode } from "react";
import { ModelColorContext } from "#/components/chart/chartColors";
import type { FamilyId } from "#/domain/model";
import { type Coverage, undrawnReason } from "#/lib/coverage";
import { familyName } from "#/lib/families";
import { allSelected, toggled, toggledGroup } from "#/lib/view";
import { OptionButton } from "../OptionButton";

/** The models on the charts, and how to change them. */
export type Selection = {
	selected: readonly FamilyId[];
	onSelect: (families: FamilyId[]) => void;
};

export function ModelGroup({
	title,
	families,
	selection: { selected, onSelect },
	coverage,
	actions,
}: {
	title: string;
	families: readonly FamilyId[];
	selection: Selection;
	coverage: Coverage;
	/** Picks many of them at once. */
	actions?: ReactNode;
}) {
	const chosen = new Set(selected);
	return (
		<section aria-label={title} className="mb-5">
			<div className="mb-1 flex flex-wrap items-center justify-between gap-2">
				<h3 className="text-16md font-black">{title}</h3>
				{actions && <div className="flex gap-1.5">{actions}</div>}
			</div>
			{families.length === 0 && <p>No model matches.</p>}
			<ul>
				{families.map((family) => (
					<ModelRow
						key={family}
						family={family}
						checked={chosen.has(family)}
						note={undrawnReason(coverage, family)}
						onToggle={() => onSelect(toggled(selected, family))}
					/>
				))}
			</ul>
		</section>
	);
}

/** Picks or clears a whole set of models at once; nothing for an empty one. */
export function WholeGroup({
	label,
	group,
	selection: { selected, onSelect },
}: {
	label: string;
	group: readonly FamilyId[];
	selection: Selection;
}) {
	if (group.length === 0) return null;
	return (
		<OptionButton
			label={label}
			on={allSelected(selected, group)}
			onClick={() => onSelect(toggledGroup(selected, group))}
			compact
		/>
	);
}

/** A model in its charts' color, and why it draws nothing if it doesn't. */
function FamilyName({
	family,
	note,
}: {
	family: FamilyId;
	note: string | null;
}) {
	return (
		<span className="py-1 leading-tight">
			<b style={{ color: use(ModelColorContext)(family) }}>
				{familyName(family)}
			</b>
			{note && ` ${note}`}
		</span>
	);
}

function ModelRow({
	family,
	checked,
	note,
	onToggle,
}: {
	family: FamilyId;
	checked: boolean;
	note: string | null;
	onToggle: () => void;
}) {
	return (
		<li>
			<label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-15md pointer-coarse:min-h-11">
				<input
					type="checkbox"
					checked={checked}
					onChange={onToggle}
					className="check"
				/>
				<FamilyName family={family} note={note} />
			</label>
		</li>
	);
}
