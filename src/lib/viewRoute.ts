import { getRouteApi } from "@tanstack/react-router";
import type { PinLink } from "#/components/chart/pinLink";
import { useRenderedView } from "./sharedLink";
import {
	linkedPinsOn,
	NO_LINKED_PINS,
	type PinnableChart,
	pinsPatch,
	type ViewSearch,
} from "./view";
const Route = getRouteApi("/");
/** Patches the page's search params in place: no history entry, no scroll. */
export function useViewUpdate() {
	const navigate = Route.useNavigate();
	return (patch: Partial<ViewSearch>) =>
		navigate({
			search: (prev) => ({ ...prev, ...patch }),
			replace: true,
			resetScroll: false,
		});
}

export function useLinkedPins(chart: PinnableChart): PinLink {
	const pins = useRenderedView(
		Route.useSearch({
			select: (search) => linkedPinsOn(search, chart),
			structuralSharing: true,
		}),
		NO_LINKED_PINS,
	);
	const update = useViewUpdate();
	return {
		...pins,
		onChange: (next) => {
			void update(pinsPatch(chart, next));
		},
	};
}
