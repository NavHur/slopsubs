import type { ChartFrame } from "../ChartSection";
import { RankedSection } from "../RankedSection";
import { TasksSection } from "../TasksSection";
import { TradeoffSection } from "../TradeoffSection";
import { ValueSection } from "../ValueSection";
import type { ValuePageState } from "./useValuePage";

export function ChartSections({ page }: { page: ValuePageState }) {
	const { view, update, plot } = page;
	const { pricings, charts } = plot;
	const frame = {
		pricings: [...pricings.values()],
		view,
		onViewChange: update,
		sentence: null,
		undrawn: [],
	} satisfies ChartFrame;
	return (
		<>
			<ValueSection plot={charts["cost-vs-score"]} frame={frame} />
			<TradeoffSection plot={charts.tradeoffs} frame={frame} />
			<TasksSection plot={charts["tasks-per-week"]} frame={frame} />
			<RankedSection plot={charts["ranked-cost"]} frame={frame} />
		</>
	);
}
