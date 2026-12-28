import type { ScaleLinear } from "d3-scale";
import { formatUsd } from "#/lib/format";
import {
	TITLE_ROW_RISE_PX,
	X_TICK_LABEL_DROP_PX,
	xTickLabelBox,
	Y_TICK_LABEL_GAP_PX,
	yTickLabelBox,
} from "./axisLabels";
import type { AxisReadouts } from "./axisReadouts";
import { type AxisScale, type ChartLayout, px, type XScale } from "./geometry";
import { overlaps, type Rect } from "./rects";

type AxesProps = {
	x: XScale;
	y: ScaleLinear<number, number>;
	right: number;
	ticks: number[];
	scale: AxisScale;
	layout: ChartLayout;
	/** The shown points' values, which hide the tick labels they cover. */
	readouts: readonly AxisReadouts[];
	axisLabel: string;
};

const TITLE_CLASS = "fill-fg font-bold";

/** Gridlines, tick labels and both axis titles. */
export function Axes(props: AxesProps) {
	const { right, scale, layout, axisLabel } = props;
	const { margin, height } = layout;
	const bottom = height - margin.bottom;
	return (
		<g className="fill-muted text-16md tabular-nums">
			<ScoreTicks {...props} />
			<line
				x1={margin.left}
				x2={right}
				y1={bottom}
				y2={bottom}
				className="stroke-fg"
				strokeWidth={2}
			/>
			<CostTicks {...props} />
			<text
				x={margin.left}
				y={margin.top - TITLE_ROW_RISE_PX}
				className={TITLE_CLASS}
			>
				{axisLabel}
			</text>
			<text
				x={(margin.left + right) / 2}
				y={height - 6}
				textAnchor="middle"
				className={TITLE_CLASS}
			>
				{costTitle(scale, layout)}
			</text>
		</g>
	);
}

/** The cost axis's title, shorter on a phone, which has no room for it all. */
function costTitle(scale: AxisScale, { compact }: ChartLayout): string {
	if (compact)
		return `Effective cost, USD${scale === "log" ? " (log scale)" : ""}`;
	return `Effective cost per task (USD${scale === "log" ? ", log scale" : ""})`;
}

function isCovered(readouts: readonly AxisReadouts[], label: Rect) {
	return readouts.some((r) => overlaps(label, r.x) || overlaps(label, r.y));
}

/** A gridline and its label at each score tick. */
function ScoreTicks({ y, right, layout, readouts }: AxesProps) {
	const { margin } = layout;
	return y.ticks(layout.compact ? 5 : 6).map((t) => (
		<g key={t}>
			<line
				x1={margin.left}
				x2={right}
				y1={px(y(t))}
				y2={px(y(t))}
				className="stroke-grid"
			/>
			{!isCovered(readouts, yTickLabelBox(String(t), y(t), layout)) && (
				<text
					x={margin.left - Y_TICK_LABEL_GAP_PX}
					y={px(y(t))}
					dy="0.32em"
					textAnchor="end"
				>
					{t}
				</text>
			)}
		</g>
	));
}

function CostTicks({
	x,
	ticks,
	layout,
	readouts,
}: Pick<AxesProps, "x" | "ticks" | "layout" | "readouts">) {
	const bottom = layout.height - layout.margin.bottom;
	function isShown(t: number) {
		return !isCovered(readouts, xTickLabelBox(formatUsd(t), x(t), layout));
	}
	return ticks.filter(isShown).map((t) => (
		<text
			key={t}
			x={px(x(t))}
			y={bottom + X_TICK_LABEL_DROP_PX}
			textAnchor="middle"
		>
			{formatUsd(t)}
		</text>
	));
}
