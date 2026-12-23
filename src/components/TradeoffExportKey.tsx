import { type TimedPoint, tradeoffFrontier } from "#/domain/tradeoffs";

/**
 * The same key for the PNG header, which draws each text node as one line
 * without wrapping and trims its spaces: so one short line per node.
 */
export function TradeoffExportKey({
	points,
}: {
	points: readonly TimedPoint[];
}) {
	const worth = tradeoffFrontier(points).size;
	return (
		<div className="text-13md leading-5 text-muted">
			<span className="block">{`${worth} of ${points.length} options worth weighing`}</span>
			<span className="block">Full strength: worth weighing</span>
			<span className="block">
				Faded: another is no worse on all, better on one
			</span>
		</div>
	);
}
