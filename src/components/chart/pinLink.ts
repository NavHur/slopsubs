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

function sameRefs(a: LinkedPins, b: LinkedPins) {
	return a.pinned === b.pinned && a.held === b.held;
}

/** Looks a ref up among the plotted points; one off the chart reads as none. */
function keyOf(refs: ReadonlyMap<string, string>, ref: string | null) {
	if (ref === null) return null;
	for (const [key, pointRef] of refs) if (pointRef === ref) return key;
	return null;
}

function refOf(refs: ReadonlyMap<string, string>, key: string | null) {
	return key === null ? null : (refs.get(key) ?? null);
}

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
	const incoming = useIncomingPins(link, refs);
	const current = incoming ?? pins;
	const pinned = refOf(refs, current.pinned);
	const held = pinned === null ? null : refOf(refs, current.held);
	useLinkRewrite(link, { pinned, held });
	return incoming;
}

/** The link's pins, by point key, on the render that first sees them. */
function useIncomingPins(
	link: PinLink | null,
	refs: ReadonlyMap<string, string>,
): PointPins | null {
	const [seenLink, setSeenLink] = useState(NO_LINKED_PINS);
	if (!link || sameRefs(seenLink, link)) return null;
	setSeenLink({ pinned: link.pinned, held: link.held });
	return { pinned: keyOf(refs, link.pinned), held: keyOf(refs, link.held) };
}

/** Writes the chart's pins to the link whenever either side differs. */
function useLinkRewrite(link: PinLink | null, { pinned, held }: LinkedPins) {
	const linkedPinned = link?.pinned;
	const linkedHeld = link?.held;
	const write = useEffectEvent((pins: LinkedPins) => link?.onChange(pins));
	useEffect(() => {
		// Undefined only without a link; a link with no pin holds null.
		if (linkedPinned === undefined) return;
		if (pinned !== linkedPinned || held !== linkedHeld) {
			write({ pinned, held });
		}
	}, [pinned, held, linkedPinned, linkedHeld]);
}
