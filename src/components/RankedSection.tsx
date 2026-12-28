import { FootingKey } from "#/components/chart/FootingDot";
import { RankedChart } from "#/components/chart/RankedChart";
import type { CostRow } from "#/domain/ranges";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { Footing } from "#/lib/footing";
import type { ChartPlots } from "#/lib/pagePlot";
import { type ChartFrame, ChartSection } from "./ChartSection";
import { ApiOption, PromoOption } from "./PriceOptions";

function chart(rows: readonly CostRow[]) {
	return <RankedChart rows={rows} />;
}

/** Rows on a plan, firm or estimated, and rows at API prices. */
const RANKED_FOOTINGS: readonly Footing[] = ["plan", "estimated", "api"];

/** Every compared model on every compared plan, and at API prices, cheapest
 * first. */
export function RankedSection({
	plot,
	frame,
}: {
	plot: ChartPlots["ranked-cost"];
	frame: ChartFrame;
}) {
	const { view } = frame;
	const benchmark = BENCHMARK_VIEWS[view.benchmark];
	return (
		<ChartSection
			id="ranked-cost"
			plot={plot}
			frame={frame}
			options={
				<>
					<ApiOption frame={frame} />
					<PromoOption frame={frame} />
				</>
			}
			renderChart={(rows) => (
				<>
					<FootingKey footings={RANKED_FOOTINGS} className="mb-3" />
					{chart(rows)}
				</>
			)}
			png={(rows) => ({
				chart: chart(rows),
				legend: (
					<FootingKey footings={RANKED_FOOTINGS} className="justify-end" />
				),
				title: `Effective cost per ${benchmark.tabLabel} task, cheapest first`,
				fileName: `slopsubs-ranked-cost-${benchmark.id}.png`,
				height: "content",
			})}
			note={
				<p>
					Each model on each compared plan, and those models at API prices when
					they are on, from low to max effort. Rows rank by their cheapest
					effort, so the top rows are the cheapest way to run a task at all.
				</p>
			}
		/>
	);
}
