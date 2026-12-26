import type { AxisReadout, AxisReadouts } from "./axisReadouts";
import { type ChartLayout, px } from "./geometry";

const DASHED = "5 5";

/**
 * Guides from a point to both axes, where blocks in its colour show its value;
 * the axes hide the tick labels the blocks cover. A compared point's guides are dashed and
 * the selected point's solid.
 */
export function Crosshair({
	readouts,
	layout,
	color,
	solid = false,
}: {
	readouts: AxisReadouts;
	layout: ChartLayout;
	color: string;
	/** Draw the guides unbroken, for the selected point under a comparison. */
	solid?: boolean;
}) {
	const dash = solid ? undefined : DASHED;
	const { margin, height } = layout;
	const cx = px(readouts.at.x);
	const cy = px(readouts.at.y);
	return (
		// oxlint-disable-next-line jsx-a11y/no-aria-hidden-on-focusable -- an SVG group is not focusable; the point's own label already reads these values
		<g
			aria-hidden="true"
			className="pointer-events-none text-14md font-bold tabular-nums"
			strokeWidth={2}
			style={{ color }}
		>
			<line
				x1={margin.left}
				x2={cx}
				y1={cy}
				y2={cy}
				stroke="currentColor"
				strokeDasharray={dash}
			/>
			<line
				x1={cx}
				x2={cx}
				y1={cy}
				y2={height - margin.bottom}
				stroke="currentColor"
				strokeDasharray={dash}
			/>
			<Readout readout={readouts.y} />
			<Readout readout={readouts.x} />
		</g>
	);
}

function Readout({ readout }: { readout: AxisReadout }) {
	const { text, left, top, width, height } = readout;
	return (
		<g>
			<rect
				x={px(left)}
				y={px(top)}
				width={width}
				height={height}
				fill="currentColor"
			/>
			<text
				x={px(left + width / 2)}
				y={px(top + height / 2)}
				dy="0.32em"
				textAnchor="middle"
				className="fill-bg stroke-none"
			>
				{text}
			</text>
		</g>
	);
}
