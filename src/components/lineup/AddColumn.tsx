import type { CSSProperties } from "react";
import { formatCost } from "#/lib/format";
import { ListOpener } from "../choose/ListOpener";
import type { Comparison } from "../page/useComparison";

/** An empty place beside the compared plans, as tall as the week, which opens
 * the list of plans. */
export function AddColumn({
	week,
	comparison: { values, lists },
}: {
	/** The week's part of the tallest thing in the lineup. */
	week: number;
	comparison: Comparison;
}) {
	const prices = values.map(({ plan }) => plan.monthlyPriceUsd);
	const style: CSSProperties & Record<"--week", number> = { "--week": week };
	return (
		<li className="column add-column" style={style}>
			<ListOpener
				onOpen={() => lists.show("plans")}
				className="add-box display"
			>
				<span aria-hidden="true">+ </span>Add a plan
			</ListOpener>
			<div className="under band">
				<p className="add-note">
					{values.length} plans, from {formatCost(Math.min(...prices))} to{" "}
					{formatCost(Math.max(...prices))} a month
				</p>
			</div>
		</li>
	);
}
