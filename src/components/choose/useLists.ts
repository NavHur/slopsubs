import { useMemo, useState } from "react";
import type { PlanId } from "#/domain/model";

export type List = "plans" | "models";

export type OpenList = {
	list: List;
	/** The compared plan whose place the next pressed one takes. */
	inPlaceOf: PlanId | null;
	/** Goes up each time a button opens a list, so that the list takes the focus
	 * even where it was open already. */
	opening: number;
};

/** Which list of choices is open, and the ways to open and close it, which stay
 * the same, so that the memoized charts aren't drawn anew for them. A swap ends
 * once its plan is no longer compared. */
export function useLists(compared: readonly PlanId[]) {
	const [open, setOpen] = useState<OpenList | null>(null);
	const [seen, setSeen] = useState(compared);
	if (seen !== compared) {
		setSeen(compared);
		const target = open?.inPlaceOf;
		if (target && seen.includes(target) && !compared.includes(target))
			setOpen({ ...open, inPlaceOf: null });
	}
	const ways = useMemo(() => {
		function openWith(next: Pick<OpenList, "list" | "inPlaceOf">) {
			setOpen((last) => ({ ...next, opening: (last?.opening ?? 0) + 1 }));
		}
		return {
			show: (list: List) => openWith({ list, inPlaceOf: null }),
			/** Opens the plans to put another in this one's place. */
			showInPlaceOf: (id: PlanId) => openWith({ list: "plans", inPlaceOf: id }),
			/** Has the next pressed plan take this one's place too. */
			keepSwapping: (id: PlanId) =>
				setOpen((last) => last && { ...last, inPlaceOf: id }),
			close: () => setOpen(null),
		};
	}, []);
	return { open, ...ways };
}
