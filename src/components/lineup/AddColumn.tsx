import type { CSSProperties } from "react";
import type { Plan } from "#/domain/model";
import { markedPrice, starNote } from "#/lib/verdictCopy";
import { ListOpener } from "../choose/ListOpener";
import type { Comparison } from "../page/useComparison";

/** An empty place beside the compared plans, as tall as the week but never too
 * short for its words, which opens the list of plans. */
export function AddColumn({
	week,
	comparison: { values, lists },
}: {
	/** The week's part of the tallest thing in the lineup. */
	week: number;
	comparison: Comparison;
}) {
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
				<PriceRange plans={values.map(({ plan }) => plan)} />
			</div>
		</li>
	);
}

/** How many plans there are and what they cost, starred as their prices are in
 * the list. */
function PriceRange({ plans }: { plans: readonly Plan[] }) {
	const byPrice = [...plans].sort(
		(a, b) => a.monthlyPriceUsd - b.monthlyPriceUsd,
	);
	const cheapest = byPrice.at(0);
	const dearest = byPrice.at(-1);
	if (!cheapest || !dearest) return null;
	const star = starNote([cheapest, dearest]);
	return (
		<>
			<p className="add-note">
				{plans.length} plans, from {markedPrice(cheapest)} to{" "}
				{markedPrice(dearest)} a month
			</p>
			{star && <p className="add-note">{star}</p>}
		</>
	);
}
