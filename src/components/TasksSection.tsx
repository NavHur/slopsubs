import { FootingKey } from "#/components/chart/FootingDot";
import { TasksChart } from "#/components/chart/TasksChart";
import type { PlanTasks } from "#/domain/ranges";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { Footing } from "#/lib/footing";
import type { ChartPlot } from "#/lib/pagePlot";
import type { ChartView } from "#/lib/view";
import { ChartSection } from "./ChartSection";
import { PromoToggle } from "./PromoToggle";

/** Every row is on a plan, whose cap is firm or estimated. */
const TASK_FOOTINGS: readonly Footing[] = ["plan", "estimated"];

function chart(plans: readonly PlanTasks[]) {
	return <TasksChart plans={plans} />;
}

/** How many of the benchmark's tasks each plan's weekly cap pays for. */
export function TasksSection({
	plot,
	view,
	onViewChange,
}: {
	/** Each plan's rows, or why there are none; see pagePlot. */
	plot: ChartPlot<PlanTasks>;
	view: ChartView;
	onViewChange: (patch: Partial<ChartView>) => void;
}) {
	const benchmark = BENCHMARK_VIEWS[view.benchmark];
	return (
		<ChartSection
			id="tasks-per-week"
			title="Tasks per week on each plan"
			plot={plot}
			controls={<PromoToggle view={view} onViewChange={onViewChange} />}
			lede={
				<>
					<p className="mb-3 max-w-[72ch] text-[13px] leading-5 text-muted">
						How many {benchmark.tabLabel} tasks a plan's weekly cap pays for
						when spent on one model at one effort: the cap in API-priced dollars
						over the task's API price. A plan's rows are alternatives, not a
						sum, and bundled API credit is left out.
					</p>
					<FootingKey footings={TASK_FOOTINGS} className="mb-3" />
				</>
			}
			draw={chart}
			png={(plans) => ({
				chart: chart(plans),
				legend: <FootingKey footings={TASK_FOOTINGS} className="justify-end" />,
				title: `${benchmark.tabLabel} tasks per week on each plan`,
				fileName: `slopsubs-tasks-per-week-${benchmark.id}.png`,
				height: "content",
			})}
		/>
	);
}
