import type { ComponentProps, ReactNode } from "react";
import { leaderboards } from "#/data";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { Rail } from "../choose/Rail";
import { PageFooter } from "../PageFooter";
import { PageHeader } from "./PageHeader";
import { UnloadedNotes } from "./UnloadedNotes";
import type { Comparison } from "./useComparison";

/** What both pages share: the header, everything the visitor chooses beside
 * the page's own part, and the sources. */
export function PageFrame({
	header,
	comparison,
	planSources,
	children,
}: {
	header: ComponentProps<typeof PageHeader>;
	comparison: Comparison;
	/** Says where to find each plan's own sources. */
	planSources: ReactNode;
	children: ReactNode;
}) {
	const { benchmark } = comparison;
	return (
		<>
			<UnloadedNotes />
			<div className="page">
				<PageHeader {...header} />
				<Rail comparison={comparison} />
				<main data-view-dependent>{children}</main>
				<PageFooter
					benchmark={BENCHMARK_VIEWS[benchmark]}
					fetchedAt={leaderboards[benchmark].fetchedAt}
				>
					{planSources}
				</PageFooter>
			</div>
		</>
	);
}
