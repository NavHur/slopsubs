import { ENTRY_RANGE_WORDS } from "#/lib/numberEntry";

/** Says what a field takes, when its text isn't that. */
export function EntryError({ id, children }: { id: string; children: string }) {
	return (
		<p id={id} role="alert" className="mb-2 text-18md font-bold">
			{children} {ENTRY_RANGE_WORDS}.
		</p>
	);
}
