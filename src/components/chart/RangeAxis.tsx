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
			className="grid items-end border-b-2 border-fg pb-1 text-14md"
			style={{ gridTemplateColumns: layout.columns, columnGap: COLUMN_GAP_PX }}
		>
			<b className={cn("font-bold", layout.compact && "col-span-2")}>
				{units.axisLabel}
			</b>
			<svg
				width={layout.trackWidth}
				height={18}
				aria-hidden="true"
				className={cn("block overflow-visible", layout.compact && "col-span-2")}
			>
				{ticks.map((tick) => (
					<text
						key={tick}
						x={x(tick)}
						y={14}
						textAnchor="middle"
						className="fill-muted tabular-nums"
					>
						{units.format(tick)}
					</text>
				))}
			</svg>
		</div>
	);
}
