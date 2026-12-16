import {
	createContext,
	useContext,
	useEffect,
	useEffectEvent,
	useState,
} from "react";
import { type LinkedPins, NO_LINKED_PINS } from "#/lib/view";
import type { PointPins } from "./focusState";

/** A chart's pins as the page's link holds them, and how to change them. */
export type PinLink = LinkedPins & { onChange: (pins: LinkedPins) => void };

/**
 * The link the chart below keeps its pins in. Without one, as in a PNG
 * export or a test, a chart keeps its pins to itself.
 */
export const PinLinkContext = createContext<PinLink | null>(null);

const sameRefs = (a: LinkedPins, b: LinkedPins) =>
	a.pinned === b.pinned && a.held === b.held;

/** Looks a ref up among the plotted points; one off the chart reads as none. */
function keyOf(refs: ReadonlyMap<string, string>, ref: string | null) {
	if (ref === null) return null;
	for (const [key, pointRef] of refs) if (pointRef === ref) return key;
	return null;
}

const refOf = (refs: ReadonlyMap<string, string>, key: string | null) =>
	key === null ? null : (refs.get(key) ?? null);

/**
 * Keeps a chart's pins and its link in step. When the link changes (it
 * loads, or another chart takes the pin), it returns the link's pins, which
 * the chart adopts in this render so it never draws the old ones; when the
 * chart's pins change, it rewrites the link. A link naming a point off the
 * chart adopts no pin, and the rewrite then drops it from the URL.
 *
 * @param pins The chart's pins, by point key.
 * @param refs Each plotted point's key, and its ref in a link.
 * @returns The pins to adopt now, or null to keep the chart's own.
 */
export function usePinLink(
	pins: PointPins,
	refs: ReadonlyMap<string, string>,
): PointPins | null {
	const link = useContext(PinLinkContext);
	const [seenLink, setSeenLink] = useState(NO_LINKED_PINS);
	let incoming: PointPins | null = null;
	if (link && !sameRefs(seenLink, link)) {
		setSeenLink({ pinned: link.pinned, held: link.held });
		incoming = {
			pinned: keyOf(refs, link.pinned),
			held: keyOf(refs, link.held),
		};
	}
	const current = incoming ?? pins;
	const pinned = refOf(refs, current.pinned);
	const written: LinkedPins = {
		pinned,
		held: pinned === null ? null : refOf(refs, current.held),
	};
	const write = useEffectEvent(() => {
		if (link && !sameRefs(written, link)) link.onChange(written);
	});
	useEffect(
		() => write(),
		[written.pinned, written.held, link?.pinned, link?.held],
	);
	return incoming;
}
