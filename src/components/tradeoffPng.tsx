import { PricingKey } from "#/components/chart/PricingKey";
import type { Angles } from "#/components/chart/projection";
import { TradeoffChart } from "#/components/chart/TradeoffChart";
import { linePoints } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import type { ChartPng } from "#/lib/chart-export";
import { TradeoffExportKey } from "./TradeoffExportKey";
import type { Plotted } from "./TradeoffKey";

function ignoreTurn() {
	// The exported image cannot be turned.
}

/** The trade-off chart's PNG. */
export function tradeoffPng(
	{ pricings, shown }: Plotted,
	angles: Angles,
	benchmark: BenchmarkView,
): ChartPng {
	return {
		chart: (
			<TradeoffChart
				series={shown}
				angles={angles}
				onAnglesChange={ignoreTurn}
				view={benchmark}
			/>
		),
		legend: (
			<div className="flex flex-col items-end gap-1">
				<TradeoffExportKey points={linePoints(shown)} />
				<PricingKey pricings={pricings} className="justify-end" />
			</div>
		),
		title: `Cost, time and ${benchmark.tabLabel} score`,
		fileName: `slopsubs-tradeoffs-${benchmark.id}.png`,
		height: "content",
	};
}
