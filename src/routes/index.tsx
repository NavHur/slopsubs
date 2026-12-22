import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
	type Ref,
	useCallback,
	useImperativeHandle,
	useMemo,
	useRef,
	useState,
} from "react";
import { PlanFitSection } from "#/components/fit/PlanFitSection";
import { ChartSettingsMenu, ThemeToggle } from "#/components/HeaderActions";
import { ReasoningFilter } from "#/components/ModelFilters";
import { PageFooter } from "#/components/PageFooter";
import {
	PickerPanel,
	type PickerTab,
	PickerTabs,
} from "#/components/PickerTabs";
import { PlotFilters } from "#/components/PlotFilters";
import { RankedSection } from "#/components/RankedSection";
import { SectionNav } from "#/components/SectionNav";
import {
	type Coverage,
	FamilyList,
	PlanList,
	SkipToPlans,
} from "#/components/Sidebar";
import { SidePanel } from "#/components/SidePanel";
import { TasksSection } from "#/components/TasksSection";
import { TradeoffSection } from "#/components/TradeoffSection";
import { ValueSection } from "#/components/ValueSection";
import { leaderboards } from "#/data";
import { BENCHMARK_IDS, type BenchmarkId } from "#/domain/enums";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { type ChartSelection, pickPatch } from "#/lib/fitCharts";
import { pagePlot } from "#/lib/pagePlot";
import { plansPriced } from "#/lib/promos";
import { useRenderedView, useSettleLinkedView } from "#/lib/sharedLink";
import { SCROLL_END_ID, useSectionNav } from "#/lib/useSectionNav";
import {
	CHART_SECTIONS,
	type ChartSectionId,
	type ChartView,
	DEFAULT_MODELS_VIEW,
	DEFAULT_VIEW,
	FIT_ONLY_PARAMS,
	hiddenReasoning,
	isDefaultModelsView,
	initialSection,
	sectionParam,
	sectionView,
	PIN_PARAMS,
	planToggled,
	SCROLL_ONLY_PARAMS,
	type ViewSearch,
	parseViewSearch,
} from "#/lib/view";
import { useViewUpdate } from "#/lib/viewRoute";

export const Route = createFileRoute("/")({
	validateSearch: parseViewSearch,
	component: ValueView,
});

const SECTION_LABELS: Record<ChartSectionId, string> = {
	"plan-fit": "Which plan fits",
	"cost-vs-score": "Cost vs score",
	tradeoffs: "Cost, time, score",
	"tasks-per-week": "Tasks per week",
	"ranked-cost": "Cost per task",
};
const SECTION_LINKS = CHART_SECTIONS.map((id) => ({
	id,
	label: SECTION_LABELS[id],
}));

function coverageOf(id: BenchmarkId): Coverage {
	return {
		benchmarkName: BENCHMARK_VIEWS[id].tabLabel,
		scored: new Set(leaderboards[id].models.map((m) => m.family)),
	};
}

// Built once per leaderboard, not per render or row.
const COVERAGE: Record<BenchmarkId, Coverage> = Object.fromEntries(
	BENCHMARK_IDS.map((id) => [id, coverageOf(id)]),
) as Record<BenchmarkId, Coverage>;

/** Jumps to a section the way its nav link does. */
type SectionJump = (id: ChartSectionId) => void;

/** What ChartNav lends the page: its jumps to a section and to the linked one. */
type SectionNavHandle = {
	scrollTo: SectionJump;
	jumpToLinked: () => void;
};

/**
 * The chart links. They own the section in view and the URL's `chart`, so
 * scrolling into another section re-renders the links, not the charts.
 * `navRef` lends their jumps to the rest of the page.
 */
function ChartNav({ navRef }: { navRef: Ref<SectionNavHandle> }) {
	// The URL's section, not the rendered one: the jump to it is set up on mount.
	const pin = Route.useSearch({ select: (search) => search.pin });
	const linkedChart = Route.useSearch({ select: initialSection });
	// The whole view, pins included, so a link opened in a new tab keeps them.
	const view = useRenderedView(
		Route.useSearch({ structuralSharing: true }),
		DEFAULT_VIEW,
	);
	const update = useViewUpdate();
	const router = useRouter();
	const nav = useSectionNav(CHART_SECTIONS, linkedChart, (chart) =>
		update({ chart: sectionParam(chart, pin) }),
	);
	useImperativeHandle(navRef, () => ({
		scrollTo: nav.scrollTo,
		jumpToLinked: nav.jumpToLinked,
	}));
	const sectionHref = (id: ChartSectionId) =>
		router.buildLocation({ to: "/", search: sectionView(view, id) }).href;
	return (
		<SectionNav
			sections={SECTION_LINKS}
			active={nav.active}
			hrefFor={sectionHref}
			onSelect={nav.scrollTo}
		/>
	);
}

/**
 * What the charts draw: no scroll-only, fit or pin params, so changing them
 * skips the charts and sidebar. ChartNav reads the whole view to build links.
 * Each chart follows its own pins through useLinkedPins.
 */
function toChartView(search: ViewSearch): ChartView {
	const view = { ...search };
	for (const key of [
		...SCROLL_ONLY_PARAMS,
		...FIT_ONLY_PARAMS,
		...PIN_PARAMS,
	]) {
		delete view[key];
	}
	return view;
}

/** The "Which plan fits" inputs to render; see useRenderedView. */
function useRenderedFit() {
	return useRenderedView(
		Route.useSearch({
			select: (search) => search.fit,
			structuralSharing: true,
		}),
		DEFAULT_VIEW.fit,
	);
}

/**
 * The "Which plan fits" section, bound to the URL's `fit` param. Showing its
 * result in the charts writes their params, then jumps to the first chart.
 */
function LinkedPlanFit({
	benchmark,
	promos,
	shown,
	jumpTo,
}: {
	benchmark: BenchmarkId;
	promos: boolean;
	shown: ChartSelection;
	jumpTo: SectionJump;
}) {
	const fit = useRenderedFit();
	const update = useViewUpdate();
	return (
		<PlanFitSection
			benchmark={benchmark}
			promos={promos}
			fit={fit}
			onChange={(next) => update({ fit: next })}
			charts={{
				shown,
				// After the write, so the jump's own `chart` write starts from it.
				onShow: (pick) =>
					void update(pickPatch(pick, shown)).then(() =>
						jumpTo("cost-vs-score"),
					),
			}}
		/>
	);
}

function ValueView() {
	// Structural sharing keeps the selection's identity while only `chart` or
	// `fit` changes, so the charts and sidebar skip those renders.
	const view = useRenderedView(
		Route.useSearch({ select: toChartView, structuralSharing: true }),
		DEFAULT_VIEW,
	);
	const update = useViewUpdate();
	const sectionNav = useRef<SectionNavHandle>(null);
	useSettleLinkedView(() => {
		sectionNav.current?.jumpToLinked();
	});
	const [panelOpen, setPanelOpen] = useState(false);
	const [tab, setTab] = useState<PickerTab>("plans");
	const panelOpenerRef = useRef<HTMLButtonElement>(null);
	const closePanel = useCallback(() => setPanelOpen(false), []);
	const openPanel = (list: PickerTab, opener: HTMLButtonElement) => {
		panelOpenerRef.current = opener;
		setTab(list);
		setPanelOpen(true);
	};

	const benchmark = BENCHMARK_VIEWS[view.benchmark];
	const plot = useMemo(() => pagePlot(view), [view]);
	const { pricings, charts } = plot;
	const pricingStyles = [...pricings.values()];
	const pickedCounts = {
		plans: plot.checkedPlans.length,
		models: plot.shownFamilies.length,
	};

	return (
		<div className="flex min-h-dvh flex-col bg-bg text-fg lg:h-dvh">
			<SkipToPlans onShowPlans={() => setTab("plans")} />
			{/* One sticky row from sm. On phones its two halves part: the logo scrolls away and the filters stick. */}
			<header
				inert={panelOpen}
				className="z-20 shrink-0 border-line bg-bg max-sm:contents sm:sticky sm:top-0 sm:flex sm:h-(--header-h) sm:items-center sm:gap-3 sm:border-b sm:px-7 lg:static"
			>
				<div className="flex h-[52px] shrink-0 items-center px-4 sm:flex-1 sm:px-0">
					{/* A design call, not a fix: the full reload resets the page's client state (open panels, hover), which a router Link would keep. */}
					{/* react-doctor-disable-next-line react-doctor/tanstack-start-no-anchor-element */}
					<a href="/" className="text-[22px] font-semibold tracking-tight">
						slop<span className="text-accent">subs</span>
					</a>
					<div
						data-view-dependent
						className="ml-auto flex items-center gap-1 max-sm:-mr-3"
					>
						<ThemeToggle />
						<div className="max-sm:hidden">
							<ChartSettingsMenu
								labels={view.labels}
								onLabelsChange={(labels) => update({ labels })}
							/>
						</div>
					</div>
				</div>
				<PlotFilters
					benchmark={view.benchmark}
					onBenchmarkChange={(id) => update({ benchmark: id })}
					counts={pickedCounts}
					onOpenPicker={openPanel}
					className="border-line bg-bg max-sm:sticky max-sm:top-0 max-sm:z-20 max-sm:h-(--filters-h) max-sm:border-y max-sm:px-4"
				/>
			</header>
			<div
				data-view-dependent
				className="flex-1 lg:grid lg:min-h-0 lg:grid-cols-[1fr_288px]"
			>
				<main
					inert={panelOpen}
					className="flex min-w-0 flex-col lg:overflow-y-auto"
				>
					{/* Static copy, so it stays shown while a shared link's view is pending. */}
					<div className="visible shrink-0 px-4 pt-4 pb-1 sm:px-7">
						<h1 className="text-[18px] leading-tight sm:text-[20px] font-semibold tracking-tight text-balance">
							What a task really costs on a subscription
						</h1>
						<p className="mt-1.5 max-w-[70ch] text-[14px] leading-5 text-pretty text-muted">
							slopsubs compares AI coding subscriptions by effective cost per
							task: a benchmark task's API price divided by the plan's value
							multiple, the API-priced dollars each subscription dollar buys at
							the plan's weekly cap, including any bundled API credit.
						</p>
					</div>
					<div className="sticky top-(--above-nav-h) z-10 flex h-(--section-nav-h) shrink-0 items-center border-b border-line bg-bg px-4 sm:px-7">
						<ChartNav navRef={sectionNav} />
					</div>
					<LinkedPlanFit
						benchmark={view.benchmark}
						promos={view.promos}
						shown={{
							plans: plot.checkedPlans,
							families: plot.shownFamilies,
							api: view.api,
							hiddenReasoning: hiddenReasoning(view),
						}}
						jumpTo={(id) => sectionNav.current?.scrollTo(id)}
					/>
					<ValueSection
						plot={charts["cost-vs-score"]}
						pricings={pricingStyles}
						view={view}
						onViewChange={update}
					/>
					<TradeoffSection
						view={view}
						onViewChange={update}
						plot={charts.tradeoffs}
						pricings={pricingStyles}
						benchmark={benchmark}
					/>
					<TasksSection
						plot={charts["tasks-per-week"]}
						view={view}
						onViewChange={update}
					/>
					<RankedSection
						plot={charts["ranked-cost"]}
						view={view}
						onViewChange={update}
					/>
					<PageFooter
						benchmark={benchmark}
						fetchedAt={leaderboards[view.benchmark].fetchedAt}
					/>
					{/* Overlaps the footer's last pixel, so it adds no height. */}
					<div
						id={SCROLL_END_ID}
						aria-hidden
						className="-mt-px h-px shrink-0"
					/>
				</main>
				<SidePanel
					title="Plans & models"
					tabs={
						<PickerTabs tab={tab} counts={pickedCounts} onSelect={setTab} />
					}
					view={tab}
					open={panelOpen}
					onClose={closePanel}
					opener={panelOpenerRef}
				>
					<PickerPanel id="plans" tab={tab}>
						<PlanList
							plans={plansPriced(view.promos)}
							selected={plot.checkedPlans}
							styles={pricings}
							showApi={view.api}
							onToggle={(id) => update(planToggled(view, id))}
							onToggleApi={() => update({ api: !view.api })}
						/>
					</PickerPanel>
					<PickerPanel id="models" tab={tab}>
						<FamilyList
							selected={plot.shownFamilies}
							filters={
								<ReasoningFilter
									hidden={plot.hiddenEfforts}
									onChange={(hideReasoning) => update({ hideReasoning })}
								/>
							}
							isDefault={isDefaultModelsView(view)}
							coverage={COVERAGE[view.benchmark]}
							onSelect={(next) => update({ families: next })}
							onReset={() => update(DEFAULT_MODELS_VIEW)}
							onReveal={() => setTab("models")}
						/>
					</PickerPanel>
				</SidePanel>
			</div>
		</div>
	);
}
