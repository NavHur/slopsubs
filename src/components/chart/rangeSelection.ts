import { type RefObject, useMemo, useState } from "react";
import { pointRef } from "#/lib/view";
import { useChartEscape } from "./chartFocus";
import { usePinLink } from "./pinLink";
import type { RangeGroup, RangeRow } from "./rangeRows";

/**
 * A dot's key, for the chart's roving group and its pin; a row may recur
 * across groups.
 */
export function dotKey(group: RangeGroup, row: RangeRow, dotId: string) {
	return `${group.id}/${row.id}/${dotId}`;
}

/** The dot hovered or focused, and the one pinned, by key. */
type ActiveDots = { preview: string | null; pinned: string | null };

/** The active dots, and how a row's dots change them. */
export type DotSelection = {
	active: ActiveDots;
	onPreview: (key: string | null) => void;
	onPin: (key: string) => void;
};

/** The pin after a press on `key`: that dot, or none if it was pinned. */
function toggled(pinned: string | null, key: string) {
	return pinned === key ? null : key;
}

/** Each dot's key, and its ref in a link, which names its row and effort. */
function dotRefs(groups: readonly RangeGroup[]): Map<string, string> {
	const dots = groups.flatMap((group) =>
		group.rows.flatMap((row) =>
			row.dots.map(
				(dot) =>
					[dotKey(group, row, dot.id), pointRef(row.id, dot.id)] as const,
			),
		),
	);
	return new Map(dots);
}

/** The pin kept in step with the page's link and the dots drawn. */
function useLinkedPin(groups: readonly RangeGroup[]) {
	const [stored, setPinned] = useState<string | null>(null);
	const refs = useMemo(() => dotRefs(groups), [groups]);
	let pinned = stored !== null && refs.has(stored) ? stored : null;
	if (pinned !== stored) setPinned(pinned);
	const incoming = usePinLink({ pinned, held: null }, refs);
	if (incoming) {
		pinned = incoming.pinned;
		setPinned(pinned);
	}
	return [pinned, setPinned] as const;
}

/**
 * The pinned dot, kept in the page's link; it is forgotten when it leaves
 * the chart, and Escape meant for `chart` unpins it.
 */
export function useRangePin(
	groups: readonly RangeGroup[],
	chart: RefObject<HTMLElement | null>,
) {
	const [pinned, setPinned] = useLinkedPin(groups);
	useChartEscape(chart, [
		{ open: pinned !== null, close: () => setPinned(null) },
	]);
	function toggle(key: string) {
		setPinned((current) => toggled(current, key));
	}
	return { pinned, toggle };
}
