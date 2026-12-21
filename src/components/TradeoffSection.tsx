import { useState } from "react";
import { PricingKey } from "#/components/chart/PricingKey";
import {
	type Angles,
	presetAt,
	VIEW_PRESETS,
	type ViewPreset,
} from "#/components/chart/projection";
import { TradeoffChart } from "#/components/chart/TradeoffChart";
import type { TimedPoint } from "#/domain/tradeoffs";
import { linePoints } from "#/domain/value";
import type { BenchmarkView } from "#/lib/benchmarks";
import type { ChartPlot } from "#/lib/pagePlot";
import type { PricingStyle, Series } from "#/lib/series";
import type { ChartView } from "#/lib/view";
import { ChartSection } from "./ChartSection";
import { PromoToggle } from "./PromoToggle";
import { Segmented } from "./Segmented";
import { type Plotted, TradeoffKey, tradeoffPng } from "./TradeoffKey";

const PRESET_OPTIONS = [
	{ value: "perspective", label: "3D" },
	{ value: "cost-score", label: "Cost × score" },
	{ value: "time-score", label: "Time × score" },
	{ value: "top", label: "Above" },
	{ value: "under", label: "Below" },
] as const satisfies readonly { value: ViewPreset; label: string }[];

/** The key, camera presets and turnable chart. */
function TradeoffPlot({
	plotted,
	angles,
	onAnglesChange,
	benchmark,
}: {
	plotted: Plotted;
	angles: Angles;
	onAnglesChange: (angles: Angles) => void;
	benchmark: BenchmarkView;
}) {
	return (
		<>
			<TradeoffKey
				points={linePoints(plotted.shown)}
				className="mb-3 max-w-[72ch] leading-5"
			/>
			<div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
				<Segmented<ViewPreset | "turned">
					label="Camera angle"
					options={PRESET_OPTIONS}
					value={presetAt(angles) ?? "turned"}
					onChange={(preset) => {
						if (preset !== "turned") onAnglesChange(VIEW_PRESETS[preset]);
					}}
				/>
				<span className="text-[12px] text-subtle">
					Drag, or focus the chart and use the arrow keys, to turn it. Click
					model names to pick out several.
				</span>
			</div>
			<TradeoffChart
				series={plotted.shown}
				angles={angles}
				onAnglesChange={onAnglesChange}
				view={benchmark}
			/>
			{/* At every width: the side panel's swatches are mostly out of sight. The PNG draws its own key. */}
			<PricingKey pricings={plotted.pricings} className="mt-3" />
		</>
	);
}

/**
 * The trade-off chart's section: each option's cost, time and score, under
 * every pricing the side panel turns on, told apart by marker and line.
 */
export function TradeoffSection({
	plot,
	view,
	onViewChange,
	pricings,
	benchmark,
}: {
	view: Pick<ChartView, "promos">;
	onViewChange: (patch: Partial<ChartView>) => void;
	/** The lines' timed options to draw, or why there are none; see pagePlot. */
	plot: ChartPlot<Series<TimedPoint>>;
	/** Every pricing on the page, which the key lists. */
	pricings: readonly PricingStyle[];
	/** The benchmark the points score on. */
	benchmark: BenchmarkView;
}) {
	const [angles, setAngles] = useState<Angles>(VIEW_PRESETS.perspective);
	return (
		<ChartSection
			id="tradeoffs"
			controls={<PromoToggle view={view} onViewChange={onViewChange} />}
			title="Cost, time and score"
			plot={plot}
			draw={(shown) => (
				<TradeoffPlot
					plotted={{ pricings, shown }}
					angles={angles}
					onAnglesChange={setAngles}
					benchmark={benchmark}
				/>
			)}
			png={(shown) => tradeoffPng({ pricings, shown }, angles, benchmark)}
		/>
	);
}
