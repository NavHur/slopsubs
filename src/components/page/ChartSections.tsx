import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { RankedSection } from "../RankedSection";
import { TasksSection } from "../TasksSection";
import { TradeoffSection } from "../TradeoffSection";
import { ValueSection } from "../ValueSection";
import type { ValuePageState } from "./useValuePage";

export function ChartSections({ page }: { page: ValuePageState }) {
	const { view, update, plot } = page;
	const { pricings, charts } = plot;
	const pricingStyles = [...pricings.values()];
	return (
		<>
			<ValueSection
				plot={charts["cost-vs-score"]}
				pricings={pricingStyles}
				view={view}
				onViewChange={update}
			/>
			<TradeoffSection
				plot={charts.tradeoffs}
				pricings={pricingStyles}
				benchmark={BENCHMARK_VIEWS[view.benchmark]}
			/>
			<TasksSection plot={charts["tasks-per-week"]} view={view} />
			<RankedSection plot={charts["ranked-cost"]} view={view} />
		</>
	);
}
