import { useState } from "react";
import type { Plan } from "#/domain/model";
import { planValue } from "#/domain/value";
import type { FitSearch } from "#/lib/fit";
import { AUTO, type Picks } from "#/lib/linkedPicks";
import { parseViewSearch, type ViewSearch } from "#/lib/view";
import { Strip } from "../choose/Strip";
import { ComparedPlans } from "../lineup/ComparedPlans";
import { type ComparedView, useComparison } from "./useComparison";

function ignore() {
	// The test doesn't watch this.
}

/** Everything there is to choose from and the compared plans, as the front page
 * mounts them over `plans`: what they write comes back to them as the link's
 * own view. */
export function LinkedComparison({
	plans,
	fit,
	compared = AUTO,
	link,
	onWrite = ignore,
}: {
	plans: readonly Plan[];
	fit?: FitSearch;
	/** The IDs that the link compares, unless the page picks them. */
	compared?: Picks;
	/** What else is in the link. */
	link?: Partial<ViewSearch>;
	onWrite?: (patch: Partial<ComparedView>) => void;
}) {
	const [view, setView] = useState(() => ({
		...parseViewSearch({ plans: AUTO, families: AUTO, ...link }),
		// The parser would drop the IDs of plans that only a test has.
		plans: compared,
		fit,
	}));
	const [values] = useState(() => plans.map((plan) => planValue(plan, [])));
	const comparison = useComparison({
		view,
		values,
		onChange: (patch) => {
			onWrite(patch);
			setView((last) => ({ ...last, ...patch }));
		},
	});
	return (
		<>
			<Strip comparison={comparison} />
			<main>
				<ComparedPlans comparison={comparison} />
			</main>
		</>
	);
}
