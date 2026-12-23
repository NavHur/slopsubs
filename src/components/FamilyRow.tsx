import { cn } from "cn";
import type { FamilyId } from "#/domain/model";
import {
	familyColor,
	familyLab,
	familyLabId,
	familyName,
} from "#/lib/families";
import { ProviderLogo } from "./ProviderLogo";

export function FamilyRow({
	family,
	on,
	note,
	onToggle,
}: {
	family: FamilyId;
	on: boolean;
	/** Why the family plots nothing on this benchmark, when it doesn't. */
	note: string | undefined;
	onToggle: (family: FamilyId) => void;
}) {
	const title = `${familyName(family)} · ${familyLab(family)}`;
	return (
		<li>
			<button
				type="button"
				aria-pressed={on}
				title={note ? `${title} · ${note}` : title}
				onClick={() => onToggle(family)}
				className={cn(
					"flex w-full items-center gap-2 py-1 text-left text-13md hover:text-fg aria-pressed:text-fg max-lg:min-h-11 max-lg:text-15md",
					note ? "text-subtle" : "text-muted",
				)}
			>
				<FamilyRowContent family={family} on={on} note={note} />
			</button>
		</li>
	);
}

function FamilyRowContent({
	family,
	on,
	note,
}: {
	family: FamilyId;
	on: boolean;
	note: string | undefined;
}) {
	const color = familyColor(family);
	return (
		<>
			<ProviderLogo lab={familyLabId(family)} />
			<span className="mr-auto">
				{familyName(family)}
				{note && <span className="ml-2 text-11md italic">{note}</span>}
			</span>
			<span
				className="size-2 rounded-full border"
				style={{ borderColor: color, background: on ? color : "transparent" }}
			/>
		</>
	);
}
