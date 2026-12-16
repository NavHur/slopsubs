import { cn } from "cn";

import type { Footing } from "#/lib/footing";
import { markerPath } from "./geometry";
import { PricingMarker } from "./PricingMarker";

export const FOOTING_LABEL: Record<Footing, string> = {
	plan: "Published or measured cap",
	estimated: "Estimated cap",
	api: "API price",
};

/**
 * A dot filled to show its footing, over the page background so a line
 * beneath it stays hidden. `className` styles its outline.
 */
export function FootingDot({
	footing,
	cx,
	cy,
	r,
	color,
	className,
}: {
	footing: Footing;
	cx: number;
	cy: number;
	r: number;
	color: string;
	className?: string;
}) {
	return (
		<PricingMarker
			d={markerPath("circle", cx, cy, r)}
			footing={footing}
			stroke={color}
			className={className}
		/>
	);
}

/** Key dot diameter in pixels, including the stroke. */
const KEY_DOT_PX = 10;

/** Stroke width PricingMarker draws, so the key dot fits its box. */
const KEY_DOT_STROKE_PX = 1.5;

/** The dot for one footing, sized for text, with nothing beside it. */
export function FootingMark({ footing }: { footing: Footing }) {
	const middle = KEY_DOT_PX / 2;
	return (
		<svg
			aria-hidden="true"
			width={KEY_DOT_PX}
			height={KEY_DOT_PX}
			className="shrink-0"
		>
			<FootingDot
				footing={footing}
				cx={middle}
				cy={middle}
				r={middle - KEY_DOT_STROKE_PX / 2}
				color="currentColor"
			/>
		</svg>
	);
}

/** Tells apart the dots of each footing a chart draws. */
export function FootingKey({
	footings,
	className,
}: {
	footings: readonly Footing[];
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex flex-wrap items-center gap-x-4 text-[12px] text-muted",
				className,
			)}
		>
			{footings.map((footing) => (
				<span key={footing} className="flex items-center gap-1.5">
					<FootingMark footing={footing} />
					{FOOTING_LABEL[footing]}
				</span>
			))}
		</div>
	);
}
