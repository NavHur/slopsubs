import { cn } from "cn";
import { type TimedPoint, tradeoffFrontier } from "#/domain/tradeoffs";
import type { PricingStyle, Series } from "#/lib/series";

/** The lines' timed options to draw, and every pricing on the page, which
 * the key lists. */
export type Plotted = {
	pricings: readonly PricingStyle[];
	shown: readonly [Series<TimedPoint>, ...Series<TimedPoint>[]];
};

/** How many options survive, and what the faded ones mean. */
export function TradeoffKey({
	points,
	className,
}: {
	points: readonly TimedPoint[];
	className?: string;
}) {
	const worth = tradeoffFrontier(points).size;
	return (
		<p className={cn("text-17md leading-snug text-muted", className)}>
			{`${worth} of ${points.length} options worth weighing, drawn at full strength. Faded ones have another option no worse on cost, time and score, and better on one.`}
		</p>
	);
}
