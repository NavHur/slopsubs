import type { Comparison } from "../page/useComparison";
import { FamilyBoard } from "./FamilyBoard";
import { ListBar } from "./ListBar";
import { ListDialog } from "./ListDialog";
import { PlanBoard } from "./PlanBoard";
import { WeekBoard } from "./WeekBoard";
import { WeekModels } from "./WeekModels";

const LISTS = {
	plans: { title: "Plans", region: "band", Board: PlanBoard },
	models: { title: "Models", region: "week", Board: FamilyBoard },
} as const;

/**
 * The week over the page: how much work it is and, where there is room, the
 * models that run it. The lists of plans and models open from here, from the
 * boxes and from the charts. On a phone a bar at the bottom opens them.
 */
export function Strip({ comparison }: { comparison: Comparison }) {
	return (
		<section
			aria-label="What to compare"
			className="strip week"
			data-view-dependent
		>
			<WeekBoard comparison={comparison} />
			<WeekModels comparison={comparison} />
			<ListBar comparison={comparison} />
			<OpenList comparison={comparison} />
		</section>
	);
}

function OpenList({ comparison }: { comparison: Comparison }) {
	const { open, close } = comparison.lists;
	if (!open) return null;
	const { title, region, Board } = LISTS[open.list];
	return (
		<ListDialog
			key={open.opening}
			title={title}
			region={region}
			onClose={close}
		>
			<Board comparison={comparison} />
		</ListDialog>
	);
}
