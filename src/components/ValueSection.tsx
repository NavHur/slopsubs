import type { NonEmptyReadonlyArray } from "effect/Array";
import type { AxisScale } from "#/components/chart/geometry";
import { PricingKey } from "#/components/chart/PricingKey";
import { ValueChart } from "#/components/chart/ValueChart";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { ChartPlots } from "#/lib/pagePlot";
import type { Series } from "#/lib/series";
import { type ChartFrame, ChartSection } from "./ChartSection";
import { CheckField } from "./CheckField";
import { ApiOption, PromoOption } from "./PriceOptions";
import { Segmented } from "./Segmented";

const SCALE_OPTIONS = [
	{ value: "log", label: "Log" },
	{ value: "linear", label: "Linear" },
] as const satisfies readonly { value: AxisScale; label: string }[];

function ValueOptions({ frame }: { frame: ChartFrame }) {
	const { view, onViewChange } = frame;
	return (
		<>
			<ApiOption frame={frame} />
			<PromoOption frame={frame} />
			{/* A phone's plot has no room for the names, so they stay below it. */}
			<div className="max-sm:hidden">
				<CheckField
					checked={view.labels}
					onChange={(labels) => onViewChange({ labels })}
				>
					Model names
				</CheckField>
			</div>
			<CheckField
				checked={view.pareto}
				onChange={(pareto) => onViewChange({ pareto })}
			>
				Pareto line
			</CheckField>
			<Segmented
				label="Cost axis scale"
				options={SCALE_OPTIONS}
				value={view.scale}
				onChange={(scale) => onViewChange({ scale })}
			/>
		</>
	);
}

const EFFECTIVE_COST = (
	<p>
		Effective cost is a benchmark task&apos;s API price divided by that model
		family&apos;s value multiple for the plan: the API-priced dollars each
		subscription dollar buys at the plan&apos;s weekly cap, including any
		bundled API credit.
	</p>
);

/** Each line's cost per task against its score. */
export function ValueSection({
	plot,
	frame,
}: {
	plot: ChartPlots["cost-vs-score"];
	frame: ChartFrame;
}) {
	const { pricings, view } = frame;
	const benchmark = BENCHMARK_VIEWS[view.benchmark];
	function chart(series: NonEmptyReadonlyArray<Series>, showLabels: boolean) {
		return (
			<ValueChart
				series={series}
				scale={view.scale}
				showPareto={view.pareto}
				showLabels={showLabels}
				benchmark={benchmark}
			/>
		);
	}
	return (
		<ChartSection
			id="cost-vs-score"
			plot={plot}
			frame={frame}
			options={<ValueOptions frame={frame} />}
			renderChart={(series) => (
				<>
					<div className="chart-band">{chart(series, view.labels)}</div>
					<PricingKey pricings={pricings} className="mt-3" />
				</>
			)}
			png={(series) => ({
				// Labelled whatever the Model names setting: the image leaves the
				// page, and color alone cannot tell its models apart.
				chart: chart(series, true),
				height: "content",
				legend: <PricingKey pricings={pricings} className="justify-end" />,
				title: benchmark.chartTitle,
				fileName: `slopsubs-effective-cost-${benchmark.id}.png`,
			})}
			note={EFFECTIVE_COST}
		/>
	);
}
