import type { RankedRecommendation as Ranked } from "#/domain/recommend";
import type { Heights } from "#/lib/lineup";
import { perTokenCost, perTokenEdge } from "#/lib/weekCopy";
import type { Comparison } from "../page/useComparison";
import { PriceTag } from "./PriceTag";
import { RemoveButton } from "./RemoveButton";
import { Stage } from "./Stage";

type TokenProps = {
	name: string;
	/** Whether the answer names it. */
	isNamed: boolean;
	result: Ranked;
	comparison: Comparison;
};

/** The same week with no plan: all of it loose, in no box. */
export function TokenColumn({
	heights,
	...props
}: TokenProps & { heights: Heights }) {
	return (
		<li className="column token-column">
			<Stage name={props.name} heights={heights} isEstimated={false} />
			<TokenCost {...props} />
		</li>
	);
}

function TokenCost({
	name,
	isNamed,
	result,
	comparison: { week, benchmarkName, choice },
}: TokenProps) {
	const edge = perTokenEdge(result, week.inputs, benchmarkName);
	return (
		<div className="under band">
			<PriceTag amount={perTokenCost(result)} isNamed={isNamed} />
			<p className="column-verdict">The same week with no plan</p>
			{edge && <p className="column-facts">{edge}.</p>}
			<div className="column-actions">
				<RemoveButton name={name} onRemove={choice.toggleApi} />
			</div>
		</div>
	);
}
