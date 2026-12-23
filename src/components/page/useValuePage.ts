import { getRouteApi } from "@tanstack/react-router";
import * as Struct from "effect/Struct";
import { useCallback, useMemo, useRef, useState } from "react";
import { pagePlot } from "#/lib/pagePlot";
import { useRenderedView, useSettleLinkedView } from "#/lib/sharedLink";
import {
	type ChartView,
	DEFAULT_VIEW,
	FIT_ONLY_PARAMS,
	PIN_PARAMS,
	SCROLL_ONLY_PARAMS,
	type ViewSearch,
} from "#/lib/view";
import { useViewUpdate } from "#/lib/viewRoute";
import type { PickerTab } from "../PickerTabs";
import type { SectionNavHandle } from "./ChartNav";

const Route = getRouteApi("/");

/**
 * What the charts draw: no scroll-only, fit or pin params, so changing them
 * skips the charts and sidebar. ChartNav reads the whole view to build links.
 * Each chart follows its own pins through useLinkedPins.
 */
function toChartView(search: ViewSearch): ChartView {
	return Struct.omit(search, [
		...SCROLL_ONLY_PARAMS,
		...FIT_ONLY_PARAMS,
		...PIN_PARAMS,
	]);
}

/** The picker sheet below `lg`: whether it is open, on which list. */
function usePickerSheet() {
	const [open, setOpen] = useState(false);
	const [tab, setTab] = useState<PickerTab>("plans");
	const openerRef = useRef<HTMLButtonElement>(null);
	const close = useCallback(() => setOpen(false), []);
	function openOn(list: PickerTab, opener: HTMLButtonElement) {
		openerRef.current = opener;
		setTab(list);
		setOpen(true);
	}
	return { open, tab, setTab, openerRef, close, openOn };
}

export type PickerSheetState = ReturnType<typeof usePickerSheet>;

/** The view the page draws, and a way to patch it. */
function usePageView() {
	// Structural sharing keeps the selection's identity while only `chart` or
	// `fit` changes, so the charts and sidebar skip those renders.
	const view = useRenderedView(
		Route.useSearch({ select: toChartView, structuralSharing: true }),
		DEFAULT_VIEW,
	);
	const navigate = useViewUpdate();
	function update(patch: Partial<ViewSearch>) {
		navigate(patch).catch((cause: unknown) => reportError(cause));
	}
	return { view, update };
}

export function useValuePage() {
	const { view, update } = usePageView();
	const sectionNav = useRef<SectionNavHandle>(null);
	useSettleLinkedView(() => {
		sectionNav.current?.jumpToLinked();
	});
	const sheet = usePickerSheet();
	const plot = useMemo(() => pagePlot(view), [view]);
	const pickedCounts = {
		plans: plot.checkedPlans.length,
		models: plot.shownFamilies.length,
	};
	return { view, update, sectionNav, sheet, plot, pickedCounts };
}

export type ValuePageState = ReturnType<typeof useValuePage>;
