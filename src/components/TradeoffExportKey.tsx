import { type TimedPoint, tradeoffFrontier } from "#/domain/tradeoffs";

/** The same key for the PNG header, in two statements: what is worth
 * weighing, and what a faded point means. */
export function TradeoffExportKey({
	points,
}: {
	points: readonly TimedPoint[];
}) {
	const worth = tradeoffFrontier(points).size;
	return (
		<div className="text-14md leading-5 text-muted">
			<span className="block">{`${worth} of ${points.length} options worth weighing, at full strength`}</span>
			<span className="block">
				Faded: another is no worse on all, better on one
			</span>
		</div>
	);
}
