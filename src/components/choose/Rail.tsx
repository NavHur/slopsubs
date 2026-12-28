import { MODELS_ID, PLANS_ID } from "../page/anchors";
import type { Comparison } from "../page/useComparison";
import { FamilyBoard } from "./FamilyBoard";
import { ListBar } from "./ListBar";
import { PlanBoard } from "./PlanBoard";
import { WeekBoard } from "./WeekBoard";

/**
 * Everything the visitor chooses: their week, the models that run it and the
 * plans to compare. It stands beside the page where there is room. On a phone
 * the week lies at the top of the page, and the lists open from a bar.
 */
export function Rail({ comparison }: { comparison: Comparison }) {
	return (
		<section aria-label="What to compare" className="rail" data-view-dependent>
			<WeekBoard comparison={comparison} />
			<section aria-labelledby={MODELS_ID} className="week board">
				<FamilyBoard comparison={comparison} headingId={MODELS_ID} />
			</section>
			<section aria-labelledby={PLANS_ID} className="band board">
				<PlanBoard comparison={comparison} headingId={PLANS_ID} />
			</section>
			<ListBar comparison={comparison} />
		</section>
	);
}
