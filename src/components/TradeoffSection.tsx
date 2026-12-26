import { useState } from "react";
import { PricingKey } from "#/components/chart/PricingKey";
import {
	type Angles,
	presetAt,
	VIEW_PRESETS,
	type ViewPreset,
} from "#/components/chart/projection";
import { TradeoffChart } from "#/components/chart/TradeoffChart";
import { linePoints } from "#/domain/value";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { ChartPlots } from "#/lib/pagePlot";
import { type ChartFrame, ChartSection } from "./ChartSection";
import { ApiOption, PromoOption } from "./PriceOptions";
import { Segmented } from "./Segmented";
import { TradeoffKey } from "./TradeoffKey";
import { tradeoffPng } from "./tradeoffPng";

const PRESET_OPTIONS = [
	{ value: "perspective", label: "3D" },
	{ value: "cost-score", label: "Cost × score" },
	{ value: "time-score", label: "Time × score" },
	{ value: "top", label: "Above" },
	{ value: "under", label: "Below" },
] as const satisfies readonly { value: ViewPreset; label: string }[];

/** The camera's set positions; none is on once the chart is turned by hand. */
function CameraPresets({
	angles,
	onAnglesChange,
}: {
	angles: Angles;
	onAnglesChange: (angles: Angles) => void;
}) {
	return (
		<Segmented<ViewPreset | "turned">
			label="Camera angle"
			options={PRESET_OPTIONS}
			value={presetAt(angles) ?? "turned"}
			onChange={(preset) => {
				if (preset !== "turned") onAnglesChange(VIEW_PRESETS[preset]);
			}}
		/>
	);
}

function TurningNote() {
	return (
		<p>
			Drag, or focus the chart and use the arrow keys, to turn it. Click model
			names to pick out several.
		</p>
	);
}

/**
 * The trade-off chart: each option's cost, time and score, under every
 * pricing the page draws, told apart by marker and line.
 */
export function TradeoffSection({
	plot,
	frame,
}: {
	plot: ChartPlots["tradeoffs"];
	frame: ChartFrame;
}) {
	const { pricings, view } = frame;
	const [angles, setAngles] = useState<Angles>(VIEW_PRESETS.perspective);
	const benchmark = BENCHMARK_VIEWS[view.benchmark];
	return (
		<ChartSection
			id="tradeoffs"
			plot={plot}
			frame={frame}
			options={
				<>
					<ApiOption frame={frame} />
					<PromoOption frame={frame} />
					<CameraPresets angles={angles} onAnglesChange={setAngles} />
				</>
			}
			renderChart={(shown) => (
				<>
					<TradeoffKey
						points={linePoints(shown)}
						className="mb-3 max-w-[72ch]"
					/>
					<TradeoffChart
						series={shown}
						angles={angles}
						onAnglesChange={setAngles}
						view={benchmark}
					/>
					<PricingKey pricings={pricings} className="mt-3" />
				</>
			)}
			png={(shown) => tradeoffPng({ pricings, shown }, angles, benchmark)}
			note={plot.kind === "draws" && <TurningNote />}
		/>
	);
}
