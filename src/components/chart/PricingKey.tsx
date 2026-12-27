import { cn } from "cn";
import type { PricingStyle } from "#/lib/series";
import { markerPath } from "./geometry";
import { LINE_STYLE } from "./lineStyle";
import { PricingMarker } from "./PricingMarker";

const SWATCH = { width: 40, height: 18 };

/** A short line with its point marker, drawn the way the chart draws the pricing. */
export function PricingSwatch({ pricing }: { pricing: PricingStyle }) {
	const { width, height } = SWATCH;
	const middle = height / 2;
	return (
		<svg width={width} height={height} aria-hidden="true" className="shrink-0">
			<line
				x1={2}
				x2={width - 2}
				y1={middle}
				y2={middle}
				stroke="currentColor"
				{...LINE_STYLE[pricing.footing]}
			/>
			<PricingMarker
				d={markerPath(pricing.marker, width / 2, middle, 5.5)}
				footing={pricing.footing}
				stroke="currentColor"
			/>
		</svg>
	);
}

/**
 * Line style and point shape of each pricing, so one model's lines can be
 * told apart under every chart that draws them and in the exported PNG.
 */
export function PricingKey({
	pricings,
	className,
}: {
	pricings: readonly PricingStyle[];
	className?: string;
}) {
	if (pricings.length === 0) return null;
	return (
		<ul
			aria-label="Line styles"
			className={cn(
				"flex flex-wrap gap-x-6 gap-y-1.5 text-17md font-bold",
				className,
			)}
		>
			{pricings.map((pricing) => (
				<li key={pricing.id} className="flex items-center gap-2">
					<PricingSwatch pricing={pricing} />
					{pricing.footing === "estimated"
						? `${pricing.label} (estimated cap)`
						: pricing.label}
				</li>
			))}
		</ul>
	);
}
