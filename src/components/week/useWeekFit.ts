import { useEffect, useEffectEvent, useState } from "react";
import type { BenchmarkId } from "#/domain/enums";
import { type FitSearch, OPENING_FIT } from "#/lib/fit";

/** How long the week rests before it goes in the URL: a dragged handle moves
 * it many times a second, and browsers limit how often a page may do that. */
const WRITE_DELAY_MS = 200;

/** What the week writes to the URL. */
export type WeekPatch = {
	fit?: FitSearch;
	benchmark?: BenchmarkId;
	promos?: boolean;
};

/** A week changed on the page, and whether it has been sent to the URL. */
type Edit = { fit: FitSearch; written: boolean };

/** Calls `action` after the delay, or at the next press or move of focus: what
 * is pressed may be a button that copies the link. Returns how to call it off. */
export function soon(action: () => void): () => void {
	const cancel = new AbortController();
	const { signal } = cancel;
	const timer = setTimeout(action, WRITE_DELAY_MS);
	for (const event of ["pointerdown", "focusin"])
		document.addEventListener(event, action, { capture: true, signal });
	return () => {
		clearTimeout(timer);
		cancel.abort();
	};
}

/**
 * The week on screen: the URL's, or the example when it has none, with the
 * visitor's changes on top until the URL carries them.
 */
export function useWeekFit(
	linked: FitSearch | undefined,
	write: (patch: WeekPatch) => void,
) {
	const [edit, setEdit] = useState<Edit | null>(null);
	const [seen, setSeen] = useState(linked);
	if (linked !== seen) {
		setSeen(linked);
		// A change made since the last write is still on its way to the URL.
		if (edit?.written) setEdit(null);
	}
	const fit = edit?.fit ?? linked ?? OPENING_FIT;
	const send = useEffectEvent((next: FitSearch) => {
		setEdit({ fit: next, written: true });
		write({ fit: next });
	});
	useEffect(() => {
		if (!edit || edit.written) return undefined;
		return soon(() => send(edit.fit));
	}, [edit]);
	return {
		fit,
		change: (patch: Partial<FitSearch>) =>
			setEdit({ fit: { ...fit, ...patch }, written: false }),
		/** Changes the week and the page's benchmark in one step, so that
		 * neither shows without the other. */
		changeWith: (benchmark: BenchmarkId, patch: Partial<FitSearch>) => {
			setEdit({ fit, written: true });
			write({ fit: { ...fit, ...patch }, benchmark });
		},
	};
}
