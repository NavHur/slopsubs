import { useId } from "react";
import type { Footing } from "#/lib/footing";

/** Clip just the paint so the full outline and opaque backing hide the line. */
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
				strokeWidth={1.5}
				className={className}
			/>
		</>
	);
}
