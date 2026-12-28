import { leaderboards } from "#/data";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { PageFooter } from "../PageFooter";
import { ChartsBlock } from "./ChartsBlock";
import { PageHeader } from "./PageHeader";
import { useValuePage } from "./useValuePage";
import { WeekBlock } from "./WeekBlock";

/** The page: a week and what holds it, the charts behind that, the sources. */
export function ValuePage() {
	const page = useValuePage();
	const { benchmark } = page.view;
	return (
		<>
			<PageHeader view={page.linked} page="week" />
			<main data-view-dependent>
				<WeekBlock page={page} />
				<ChartsBlock page={page} />
			</main>
			<PageFooter
				benchmark={BENCHMARK_VIEWS[benchmark]}
				fetchedAt={leaderboards[benchmark].fetchedAt}
			>
				Press a plan&apos;s box to see its own sources.
			</PageFooter>
		</>
	);
}
