import { FootingKey } from "#/components/chart/FootingDot";
import { TasksChart } from "#/components/chart/TasksChart";
import type { PlanTasks } from "#/domain/ranges";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { Footing } from "#/lib/footing";
import type { ChartPlots } from "#/lib/pagePlot";
import { type ChartFrame, ChartSection } from "./ChartSection";
import { PromoOption } from "./PriceOptions";

/** Every row is on a plan, whose cap is firm or estimated. */
const TASK_FOOTINGS: readonly Footing[] = ["plan", "estimated"];

function chart(plans: readonly PlanTasks[]) {
	return <TasksChart plans={plans} />;
}

/** How many of the benchmark's tasks each plan's weekly cap pays for. */
export function TasksSection({
	plot,
	frame,
}: {
	plot: ChartPlots["tasks-per-week"];
	frame: ChartFrame;
}) {
	const { view } = frame;
	const benchmark = BENCHMARK_VIEWS[view.benchmark];
	return (
		<ChartSection
			id="tasks-per-week"
			plot={plot}
			frame={frame}
			options={<PromoOption frame={frame} />}
			renderChart={(plans) => (
				<>
					<FootingKey footings={TASK_FOOTINGS} className="mb-3" />
					{chart(plans)}
				</>
			)}
			png={(plans) => ({
				chart: chart(plans),
				legend: <FootingKey footings={TASK_FOOTINGS} className="justify-end" />,
				title: `${benchmark.tabLabel} tasks per week on each plan`,
				fileName: `slopsubs-tasks-per-week-${benchmark.id}.png`,
				height: "content",
			})}
			note={
				<p>
					How many {benchmark.tabLabel} tasks a plan&apos;s weekly cap pays for
					when spent on one model at one effort: the cap in API-priced dollars
					over the task&apos;s API price. A plan&apos;s rows are alternatives,
					not a sum, and bundled API credit is left out.
				</p>
			}
		/>
	);
}
