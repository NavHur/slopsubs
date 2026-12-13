import type { NonEmptyReadonlyArray } from "effect/Array";
import type { AxisScale } from "#/components/chart/geometry";
import { PricingKey } from "#/components/chart/PricingKey";
import { ValueChart } from "#/components/chart/ValueChart";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { ChartPlot } from "#/lib/pagePlot";
import type { PricingStyle, Series } from "#/lib/series";
import type { ChartView } from "#/lib/view";
import { ChartSection } from "./ChartSection";
import { Segmented, Toggle } from "./Segmented";

const SCALE_OPTIONS = [
	{ value: "linear", label: "Linear" },
	{ value: "log", label: "Log" },
] as const satisfies readonly { value: AxisScale; label: string }[];

/** The cost-vs-score chart's section: each line's cost per task against its score. */
export function ValueSection({
	plot,
	pricings,
	view,
	onViewChange,
}: {
	/** The lines to draw, or why there are none; see pagePlot. */
	plot: ChartPlot<Series>;
	/** Every pricing on the page, which the key lists. */
	pricings: readonly PricingStyle[];
	view: ChartView;
	onViewChange: (patch: Partial<ChartView>) => void;
}) {
	const benchmark = BENCHMARK_VIEWS[view.benchmark];
	const chart = (
		series: NonEmptyReadonlyArray<Series>,
		showLabels: boolean,
	) => (
		<ValueChart
			series={series}
			scale={view.scale}
			showPareto={view.pareto}
			showLabels={showLabels}
			benchmark={benchmark}
		/>
	);
	return (
		<ChartSection
			id="cost-vs-score"
			title={benchmark.chartTitle}
			plot={plot}
			// Only a tagged chart fills the section; a legend needs room below.
			className={
				plot.kind === "draws" && !view.labels
					? "lg:shrink-0"
					: "lg:min-h-[540px]"
			}
			controls={
				<>
					<Toggle
						label="API prices"
						checked={view.api}
						onChange={(api) => onViewChange({ api })}
					/>
					<Toggle
						label="Pareto line"
						checked={view.pareto}
						onChange={(pareto) => onViewChange({ pareto })}
					/>
					<Segmented
						label="Cost axis scale"
						options={SCALE_OPTIONS}
						value={view.scale}
						onChange={(scale) => onViewChange({ scale })}
					/>
				</>
			}
			draw={(series) => (
				<>
					{chart(series, view.labels)}
					{/* From lg the side panel shows each plan's line style; the PNG draws its own key. */}
					<PricingKey pricings={pricings} className="mt-3 lg:hidden" />
				</>
			)}
			png={(series) => ({
				// Labelled whatever the Labels setting: the image leaves the page,
				// and colour alone cannot tell its models apart.
				chart: chart(series, true),
				legend: <PricingKey pricings={pricings} className="justify-end" />,
				title: benchmark.chartTitle,
				fileName: `slopsubs-effective-cost-${benchmark.id}.png`,
			})}
		/>
	);
}
