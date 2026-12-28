import { ENTRY_RANGE_WORDS } from "#/lib/numberEntry";

/** Says what a field takes, when its text isn't that. Clear of the field's
 * focus ring. */
export function EntryError({ id, children }: { id: string; children: string }) {
	return (
		<p id={id} role="alert" className="mt-3 mb-2 text-18md font-bold">
			{children} {ENTRY_RANGE_WORDS}.
		</p>
	);
}
