import { cn } from "cn";
import { PricingKey } from "#/components/chart/PricingKey";
import type { Angles } from "#/components/chart/projection";
import type { PricingStyle, Series } from "#/components/chart/series";
import { TradeoffChart } from "#/components/chart/TradeoffChart";
import { type TimedPoint, tradeoffFrontier } from "#/domain/tradeoffs";
import { linePoints } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import type { downloadChartPng } from "#/lib/exportPng";

/** The lines' timed options to draw, and every pricing on the page, which
 * the key lists. */
export type Plotted = {
	pricings: readonly PricingStyle[];
	shown: readonly [Series<TimedPoint>, ...Series<TimedPoint>[]];
};

/** How many options survive, and what the faded ones mean. */
export function TradeoffKey({
	points,
	className,
}: {
	points: readonly TimedPoint[];
	className?: string;
}) {
	const worth = tradeoffFrontier(points).size;
	return (
		<p className={cn("text-[13px] text-muted", className)}>
			{`${worth} of ${points.length} options worth weighing, drawn filled. Hollow ones have another option no worse on cost, time and score, and better on one.`}
		</p>
	);
}

/**
 * The same key for the PNG header, which draws each text node as one line
 * without wrapping and trims its spaces: so one short line per node.
 */
function TradeoffExportKey({ points }: { points: readonly TimedPoint[] }) {
	const worth = tradeoffFrontier(points).size;
	return (
		<div className="text-[13px] leading-5 text-muted">
			<span className="block">{`${worth} of ${points.length} options worth weighing`}</span>
			<span className="block">Filled: worth weighing</span>
			<span className="block">
				Hollow: another is no worse on all, better on one
			</span>
		</div>
	);
}

/** What `downloadChartPng` takes to export the trade-off chart. */
export function tradeoffPng(
	{ pricings, shown }: Plotted,
	angles: Angles,
	view: BenchmarkView,
): Parameters<typeof downloadChartPng>[0] {
	return {
		chart: (
			<TradeoffChart
				series={shown}
				angles={angles}
				onAnglesChange={() => {}}
				view={view}
			/>
		),
		legend: (
			<div className="flex flex-col items-end gap-1">
				<TradeoffExportKey points={linePoints(shown)} />
				<PricingKey pricings={pricings} className="justify-end" />
			</div>
		),
		title: `Cost, time and ${view.tabLabel} score`,
		fileName: `slopsubs-tradeoffs-${view.id}.png`,
		height: "content",
	};
}
