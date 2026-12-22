import type { NonEmptyReadonlyArray } from "effect/Array";
import { type AxisScale, MIN_FILL_HEIGHT } from "#/components/chart/geometry";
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
			lede={
				<p className="mb-3 max-w-[72ch] text-[13px] leading-5 text-muted">
					Effective cost is a benchmark task's API price divided by that model
					family's value multiple for the plan: the API-priced dollars each
					subscription dollar buys at the plan's weekly cap, including any
					bundled API credit.
				</p>
			}
			plot={plot}
			// Sized by its content, so the pricing key adds its own height.
			className="lg:min-h-[540px] lg:shrink-0"
			controls={
				<>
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
					{/* Keep 16px of headroom above the fill threshold. A legend needs room below. */}
					<div
						style={
							{
								"--chart-band": `${MIN_FILL_HEIGHT + 16}px`,
							} as React.CSSProperties
						}
						className="flex flex-col lg:h-(--chart-band) lg:has-[[data-model-legend]]:h-auto"
					>
						{chart(series, view.labels)}
					</div>
					{/* At every width: the side panel's swatches are mostly out of sight. The PNG draws its own key. */}
					<PricingKey pricings={pricings} className="mt-3" />
				</>
			)}
			png={(series) => ({
				// Labelled whatever the Labels setting: the image leaves the page,
				// and colour alone cannot tell its models apart.
				chart: chart(series, true),
				height: "content",
				legend: <PricingKey pricings={pricings} className="justify-end" />,
				title: benchmark.chartTitle,
				fileName: `slopsubs-effective-cost-${benchmark.id}.png`,
			})}
		/>
	);
}
