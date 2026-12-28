import { useId } from "react";
import type { Footing } from "#/lib/footing";

/** Stroke width of the marker outline. */
export const MARKER_STROKE_PX = 2;

/**
 * A pricing's point marker, filled to show its footing. An estimated cap clips
 * just the paint, so the full outline and opaque backing hide the line.
 */
export function PricingMarker({
	d,
	footing,
	stroke,
}: {
	d: string;
	footing: Footing;
	stroke: string;
}) {
	const id = useId();
	return (
		<>
			{footing === "estimated" && <HalfFill id={id} d={d} fill={stroke} />}
			<path
				d={d}
				fill={{ estimated: "none", api: "var(--bg)", plan: stroke }[footing]}
				stroke={stroke}
				strokeWidth={MARKER_STROKE_PX}
			/>
		</>
	);
}

/**
 * Fills the left half of `d` over a page-coloured backing; `id` names the
 * clip. It ends in a slant, as an estimated plan's name does in the week.
 */
function HalfFill({ id, d, fill }: { id: string; d: string; fill: string }) {
	return (
		<>
			<clipPath id={id} clipPathUnits="objectBoundingBox">
				<path d="M0 0H0.7L0.3 1H0Z" />
			</clipPath>
			<path d={d} fill="var(--bg)" />
			<path d={d} fill={fill} clipPath={`url(#${id})`} />
		</>
	);
}
