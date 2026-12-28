import { getRouteApi } from "@tanstack/react-router";
import * as Struct from "effect/Struct";
import { useCallback, useRef } from "react";
import { useRenderedView, useSettleLinkedView } from "#/lib/sharedLink";
import {
	type ChartView,
	DEFAULT_VIEW,
	landingChart,
	NOT_CHARTED_PARAMS,
	openChart,
	type ViewSearch,
} from "#/lib/view";
import { useViewUpdate } from "#/lib/viewRoute";
import type { WeekHandle } from "../week/useWeek";
import { ANSWER_ID } from "./anchors";
import { isReturning, jumpToCharts } from "./scrollToCharts";
import { useArrivalFocus } from "./useArrivalFocus";
import { useCharts } from "./useCharts";
import { useComparison } from "./useComparison";

const Route = getRouteApi("/");

/**
 * What the charts' data depends on, so changing the week, a pin or the open
 * chart doesn't work it out again. A chart follows its own pins through
 * useLinkedPins.
 */
function toChartView(search: ViewSearch): ChartView {
	return Struct.omit(search, NOT_CHARTED_PARAMS);
}

const DEFAULT_CHART_VIEW = toChartView(DEFAULT_VIEW);

/** The view the page draws, and a way to patch it. */
function usePageView() {
	const view = useRenderedView(
		Route.useSearch({ select: toChartView, structuralSharing: true }),
		DEFAULT_CHART_VIEW,
	);
	const chart = useRenderedView(
		Route.useSearch({ select: openChart }),
		openChart(DEFAULT_VIEW),
	);
	const camera = useRenderedView(
		Route.useSearch({ select: (search) => search.camera }),
		undefined,
	);
	const linked = useRenderedView(
		Route.useSearch({ structuralSharing: true }),
		DEFAULT_VIEW,
	);
	const navigate = useViewUpdate();
	const update = useCallback(
		(patch: Partial<ViewSearch>) => {
			navigate(patch).catch((cause: unknown) => reportError(cause));
		},
		[navigate],
	);
	return { view, linked, chart, camera, update };
}

/** Where the page starts: at the charts when a link from elsewhere names one of
 * them, and at the week otherwise. */
function useLanding() {
	const lands = Route.useSearch({
		select: (search) => landingChart(search) !== undefined,
	});
	const openedInPlace = useArrivalFocus(ANSWER_ID);
	useSettleLinkedView(() => {
		if (lands && !openedInPlace && !isReturning()) jumpToCharts();
	});
}

export function useValuePage() {
	const { linked, update, ...drawn } = usePageView();
	useLanding();
	const week = useRef<WeekHandle>(null);
	const comparison = useComparison({
		ref: week,
		view: linked,
		onChange: update,
	});
	const charts = useCharts(comparison, { ...drawn, update, week });
	return {
		/** All of the view, the week and pins too, for the site's own links. */
		linked,
		comparison,
		charts,
	};
}
