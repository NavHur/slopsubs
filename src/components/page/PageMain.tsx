import { leaderboards } from "#/data";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { SCROLL_END_ID } from "#/lib/useSectionNav";
import { hiddenReasoning } from "#/lib/view";
import { PageFooter } from "../PageFooter";
import { ChartNav } from "./ChartNav";
import { ChartSections } from "./ChartSections";
import { LinkedPlanFit } from "./LinkedPlanFit";
import { PageIntro } from "./PageIntro";
import type { ValuePageState } from "./useValuePage";

/** The scrolling column: the intro, the quiz, then the charts. */
export function PageMain({ page }: { page: ValuePageState }) {
	const { view, sectionNav, sheet } = page;
	return (
		<main
			inert={sheet.open}
			className="flex min-w-0 flex-col lg:overflow-y-auto"
		>
			<PageIntro />
			<div className="sticky top-(--above-nav-h) z-10 flex h-(--section-nav-h) shrink-0 items-center border-b border-line bg-bg px-4 sm:px-7">
				<ChartNav navRef={sectionNav} />
			</div>
			<PlanFitBlock page={page} />
			<ChartSections page={page} />
			<PageFooter
				benchmark={BENCHMARK_VIEWS[view.benchmark]}
				fetchedAt={leaderboards[view.benchmark].fetchedAt}
			/>
			{/* Overlaps the footer's last pixel, so it adds no height. */}
			<div id={SCROLL_END_ID} aria-hidden className="-mt-px h-px shrink-0" />
		</main>
	);
}

function PlanFitBlock({ page }: { page: ValuePageState }) {
	const { view, plot, sectionNav } = page;
	return (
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
	);
}
