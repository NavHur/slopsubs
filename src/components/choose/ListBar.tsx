import type { Comparison } from "../page/useComparison";
import { ListOpener } from "./ListOpener";
import type { List } from "./useLists";

/** A phone's way to the lists: two buttons that stay at the bottom of the
 * screen, each with how many are picked. */
export function ListBar({
	comparison: { picked, week, lists },
}: {
	comparison: Comparison;
}) {
	return (
		<div className="list-bar">
			<ListButton list="plans" count={picked.length} onOpen={lists.show} />
			<ListButton
				list="models"
				count={week.inputs.models.length}
				onOpen={lists.show}
			/>
		</div>
	);
}

function ListButton({
	list,
	count,
	onOpen,
}: {
	list: List;
	count: number;
	onOpen: (list: List) => void;
}) {
	return (
		<ListOpener onOpen={() => onOpen(list)} className="solid band">
			Choose {list} <b className="count">{count}</b>
			<span className="sr-only"> picked</span>
		</ListOpener>
	);
}
