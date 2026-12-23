import type { NonEmptyReadonlyArray } from "effect/Array";
import type { CSSProperties, ReactNode } from "react";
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

const CHART_BAND_STYLE: CSSProperties & Record<"--chart-band", string> = {
	"--chart-band": `${MIN_FILL_HEIGHT + 16}px`,
};

function valueChart(
	series: NonEmptyReadonlyArray<Series>,
	view: ChartView,
	showLabels: boolean,
) {
	return (
		<ValueChart
			series={series}
			scale={view.scale}
			showPareto={view.pareto}
			showLabels={showLabels}
			benchmark={BENCHMARK_VIEWS[view.benchmark]}
		/>
	);
}

function CostLede() {
	return (
		<p className="mb-3 max-w-[72ch] text-13md leading-5 text-muted">
			Effective cost is a benchmark task&apos;s API price divided by that model
			family&apos;s value multiple for the plan: the API-priced dollars each
			subscription dollar buys at the plan&apos;s weekly cap, including any
			bundled API credit.
		</p>
	);
}

function ValueControls({
	view,
	onViewChange,
}: {
	view: ChartView;
	onViewChange: (patch: Partial<ChartView>) => void;
}) {
	return (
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
	);
}

/** Keeps 16px of headroom above the fill threshold. A legend needs room below. */
function ChartBand({ children }: { children: ReactNode }) {
	return (
		<div
			style={CHART_BAND_STYLE}
			className="flex flex-col lg:h-(--chart-band) lg:has-[[data-model-legend]]:h-auto"
		>
			{children}
		</div>
	);
}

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
	function chart(series: NonEmptyReadonlyArray<Series>, showLabels: boolean) {
		return valueChart(series, view, showLabels);
	}
	return (
		<ChartSection
			id="cost-vs-score"
			lede={<CostLede />}
			plot={plot}
			// Sized by its content, so the pricing key adds its own height.
			className="lg:min-h-[540px] lg:shrink-0"
			controls={<ValueControls view={view} onViewChange={onViewChange} />}
			renderChart={(series) => (
				<>
					<ChartBand>{chart(series, view.labels)}</ChartBand>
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
