import type { ReactNode } from "react";
import { isEstimate } from "#/lib/lineup";
import { starNote } from "#/lib/verdictCopy";
import { perTokenCost } from "#/lib/weekCopy";
import { ANSWER_ID } from "../page/anchors";
import type { Comparison } from "../page/useComparison";
import { PromoToggle } from "../PromoToggle";
import { Answer } from "./Answer";
import { Lineup } from "./Lineup";
import { SizeSources } from "./SizeSources";

type ComparedProps = {
	comparison: Comparison;
	/** Where else this leads. */
	children?: ReactNode;
};

/** The compared plans: what the week comes to in words, then each plan's box
 * beside the others', and what their sizes rest on. */
export function ComparedPlans(props: ComparedProps) {
	return (
		<section aria-labelledby={ANSWER_ID}>
			<Answer comparison={props.comparison} />
			<Lineup comparison={props.comparison} />
			<UnderLineup {...props} />
		</section>
	);
}

/** How to read the boxes, what they rest on, and what else changes them. */
function UnderLineup({ comparison, children }: ComparedProps) {
	return (
		<div className="band lineup-notes">
			<div className="wrap">
				<PerTokenLine comparison={comparison} />
				<Legend comparison={comparison} />
				<SizeSources comparison={comparison} />
				<Options comparison={comparison}>{children}</Options>
			</div>
		</div>
	);
}

/** What the week costs with no plan, where its column has no room. */
function PerTokenLine({
	comparison: { api, result },
}: {
	comparison: Comparison;
}) {
	if (!api || result.kind === "unpriced") return null;
	return (
		<p className="per-token-line">
			Paying per token, the same week costs <b>{perTokenCost(result)}</b> a
			month.
		</p>
	);
}

/** What the boxes, their edges and the star on a price mean. */
function Legend({ comparison: { columns } }: { comparison: Comparison }) {
	const star = starNote(columns.map(({ plan }) => plan));
	return (
		<>
			{columns.some(({ kind }) => kind === "sized") && (
				<p>
					The taller the box, the more work its plan holds in a week. Red is
					your week.
					{columns.some(isEstimate) && " A dashed edge is an estimate."}
				</p>
			)}
			{star && <p>{star}</p>}
		</>
	);
}

function Options({
	comparison: { promos, countPromos },
	children,
}: ComparedProps) {
	return (
		<div className="flex flex-wrap items-center gap-x-7">
			<PromoToggle promos={promos} onChange={countPromos} />
			{children}
		</div>
	);
}
