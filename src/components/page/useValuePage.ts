import { getRouteApi } from "@tanstack/react-router";
import * as Struct from "effect/Struct";
import { useMemo, useRef, useState } from "react";
import { plans } from "#/data";
import { chartCoverage } from "#/lib/coverage";
import { pagePlot } from "#/lib/pagePlot";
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
import type { PickerTab } from "../picker/PickerTabs";
import { ANSWER_ID } from "../week/AnswerBox";
import type { WeekHandle } from "../week/useWeek";
import { isReturning, jumpToCharts } from "./scrollToCharts";
import { useArrivalFocus } from "./useArrivalFocus";

const Route = getRouteApi("/");

/**
 * What the charts' data depends on, so changing the week, a pin or the open
 * chart doesn't work it out again. A chart follows its own pins through
 * useLinkedPins.
 */
function toChartView(search: ViewSearch): ChartView {
	return Struct.omit(search, NOT_CHARTED_PARAMS);
}

/** The plan and model lists: which one is open, if either is. */
function usePicker() {
	const [open, setOpen] = useState<PickerTab | null>(null);
	/** Opens a list, or closes it when its own word is pressed again. */
	function toggle(list: PickerTab, opener: HTMLButtonElement) {
		// Closing returns focus here, and Safari doesn't focus a pressed button.
		opener.focus();
		setOpen(open === list ? null : list);
	}
	return { open, show: setOpen, close: () => setOpen(null), toggle };
}

/** The view the page draws, and a way to patch it. */
function usePageView() {
	const view = useRenderedView(
		Route.useSearch({ select: toChartView, structuralSharing: true }),
		toChartView(DEFAULT_VIEW),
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
	function update(patch: Partial<ViewSearch>) {
		navigate(patch).catch((cause: unknown) => reportError(cause));
	}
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
	const { view, linked, chart, camera, update } = usePageView();
	useLanding();
	const picker = usePicker();
	const week = useRef<WeekHandle>(null);
	const plot = useMemo(() => pagePlot(view), [view]);
	const checked = new Set(plot.checkedPlans);
	const checkedPlans = plans.filter((plan) => checked.has(plan.id));
	const coverage = chartCoverage(
		view.benchmark,
		checkedPlans,
		plot.hiddenEfforts,
	);
	return {
		view,
		/** All of the view, the week and pins too, for the site's own links. */
		linked,
		chart,
		camera,
		update,
		week,
		picker,
		plot,
		checkedPlans,
		coverage,
	};
}

export type ValuePageState = ReturnType<typeof useValuePage>;
