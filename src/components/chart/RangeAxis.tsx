import { cn } from "cn";
import {
	COLUMN_GAP_PX,
	type RangeLayout,
	type RangeScale,
} from "./rangeGeometry";
import type { RangeUnits } from "./rangeRows";

/** The axis's name and tick labels, over the tracks. */
export function RangeAxis({
	layout,
	x,
	ticks,
	units,
}: {
	layout: RangeLayout;
	x: RangeScale;
	ticks: number[];
	units: RangeUnits;
}) {
	return (
		<div
			className="grid items-end border-b border-line pb-1 text-11md text-subtle"
			style={{ gridTemplateColumns: layout.columns, columnGap: COLUMN_GAP_PX }}
		>
			<span className={layout.compact ? "col-span-2" : ""}>
				{units.axisLabel}
			</span>
			<svg
				width={layout.trackWidth}
				height={16}
				aria-hidden="true"
				className={cn("block overflow-visible", layout.compact && "col-span-2")}
			>
				{ticks.map((tick) => (
					<text
						key={tick}
						x={x(tick)}
						y={12}
						textAnchor="middle"
						className="fill-subtle text-11md tabular-nums"
					>
						{units.format(tick)}
					</text>
				))}
			</svg>
		</div>
	);
}
