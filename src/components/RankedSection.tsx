import { FootingKey } from "#/components/chart/FootingDot";
import { RankedChart } from "#/components/chart/RankedChart";
import type { CostRow } from "#/domain/ranges";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { Footing } from "#/lib/footing";
import type { ChartPlot } from "#/lib/pagePlot";
import type { ChartView } from "#/lib/view";
import { ChartSection } from "./ChartSection";
import { PromoToggle } from "./PromoToggle";
import { Toggle } from "./Segmented";

function chart(rows: readonly CostRow[]) {
	return <RankedChart rows={rows} />;
}

/** Rows on a plan, firm or estimated, and rows at API prices. */
const RANKED_FOOTINGS: readonly Footing[] = ["plan", "estimated", "api"];

/** Every model on every checked plan, and at API prices, cheapest first. */
export function RankedSection({
	plot,
	view,
	onViewChange,
}: {
	/** The rows to rank, or why there are none; see pagePlot. */
	plot: ChartPlot<CostRow>;
	view: ChartView;
	onViewChange: (patch: Partial<ChartView>) => void;
}) {
	const benchmark = BENCHMARK_VIEWS[view.benchmark];
	return (
		<ChartSection
			id="ranked-cost"
			title="Effective cost per task, cheapest first"
			plot={plot}
			controls={
				<>
					<Toggle
						label="API prices"
						checked={view.api}
						onChange={(api) => onViewChange({ api })}
					/>
					<PromoToggle view={view} onViewChange={onViewChange} />
				</>
			}
			lede={
				<>
					<p className="mb-3 max-w-[72ch] text-[13px] leading-5 text-muted">
						Each model on each selected plan, and those models at API prices
						when they are on, from low to max effort. Rows rank by their
						cheapest effort, so the top rows are the cheapest way to run a task
						at all.
					</p>
					<FootingKey footings={RANKED_FOOTINGS} className="mb-3" />
				</>
			}
			draw={chart}
			png={(rows) => ({
				chart: chart(rows),
				legend: (
					<FootingKey footings={RANKED_FOOTINGS} className="justify-end" />
				),
				title: `Effective cost per ${benchmark.tabLabel} task, cheapest first`,
				fileName: `slopsubs-ranked-cost-${benchmark.id}.png`,
				height: "content",
			})}
		/>
	);
}
