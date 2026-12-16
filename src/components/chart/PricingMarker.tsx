import { useId } from "react";
import type { Footing } from "#/lib/footing";

/**
 * A pricing's point marker, filled to show its footing. An estimated cap clips
 * just the paint, so the full outline and opaque backing hide the line.
 */
/** Stroke width of the marker outline. */
export const MARKER_STROKE_PX = 1.5;

export function PricingMarker({
	d,
	footing,
	stroke,
	className,
}: {
	d: string;
	footing: Footing;
	stroke: string;
	className?: string;
}) {
	const id = useId();
	return (
		<>
			{footing === "estimated" && (
				<>
					<clipPath id={id} clipPathUnits="objectBoundingBox">
						<rect width={0.5} height={1} />
					</clipPath>
					<path d={d} fill="var(--bg)" />
					<path d={d} fill={stroke} clipPath={`url(#${id})`} />
				</>
			)}
			<path
				d={d}
				fill={{ estimated: "none", api: "var(--bg)", plan: stroke }[footing]}
				stroke={stroke}
				strokeWidth={MARKER_STROKE_PX}
				className={className}
			/>
		</>
	);
}
