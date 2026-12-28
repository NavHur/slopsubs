import { getRouteApi } from "@tanstack/react-router";
import { useCallback } from "react";
import type { PinLink } from "#/components/chart/pinLink";
import { useRenderedView } from "./sharedLink";
import {
	linkedPinsOn,
	NO_LINKED_PINS,
	type PinnableChart,
	type LinkedPins,
	pinsPatch,
	type ViewSearch,
} from "./view";
const Route = getRouteApi("/");
/** Patches the page's search params in place: no history entry, no scroll. */
export function useViewUpdate() {
	const navigate = Route.useNavigate();
	return useCallback(
		(patch: Partial<ViewSearch>) =>
			navigate({
				search: (prev) => ({ ...prev, ...patch }),
				replace: true,
				resetScroll: false,
			}),
		[navigate],
	);
}

export function useLinkedPins(chart: PinnableChart): PinLink {
	const pins = useRenderedView(
		Route.useSearch({
			select: (search) => linkedPinsOn(search, chart),
			structuralSharing: true,
		}),
		NO_LINKED_PINS,
	);
	return pinLink(chart, pins, useViewUpdate());
}

export function pinLink(
	chart: PinnableChart,
	pins: LinkedPins,
	update: ReturnType<typeof useViewUpdate>,
): PinLink {
	return {
		...pins,
		onChange: (next) => {
			update(pinsPatch(chart, next)).catch((cause: unknown) =>
				reportError(cause),
			);
		},
	};
}
