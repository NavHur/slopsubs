import { useState } from "react";
import type { Comparison } from "../page/useComparison";
import { FamilyBoard } from "./FamilyBoard";
import { ListDialog } from "./ListDialog";
import { PlanBoard } from "./PlanBoard";

const LISTS = {
	plans: { title: "Plans", region: "band", Board: PlanBoard },
	models: { title: "Models", region: "week", Board: FamilyBoard },
} as const;
type List = keyof typeof LISTS;

/** A phone's way to the lists: two buttons that stay at the bottom of the
 * screen, each with how many are picked. */
export function ListBar({ comparison }: { comparison: Comparison }) {
	const [open, setOpen] = useState<List | null>(null);
	const counts = {
		plans: comparison.picked.length,
		models: comparison.week.inputs.models.length,
	};
	return (
		<>
			<div className="list-bar">
				<ListButton list="plans" count={counts.plans} onOpen={setOpen} />
				<ListButton list="models" count={counts.models} onOpen={setOpen} />
			</div>
			{open && (
				<OpenList
					list={open}
					comparison={comparison}
					onClose={() => setOpen(null)}
				/>
			)}
		</>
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
		<button
			type="button"
			aria-haspopup="dialog"
			onClick={({ currentTarget }) => {
				// Closing returns focus here, and Safari doesn't focus a pressed button.
				currentTarget.focus();
				onOpen(list);
			}}
			className="solid band"
		>
			Choose {list} <b className="count">{count}</b>
			<span className="sr-only"> picked</span>
		</button>
	);
}

function OpenList({
	list,
	comparison,
	onClose,
}: {
	list: List;
	comparison: Comparison;
	onClose: () => void;
}) {
	const { title, region, Board } = LISTS[list];
	return (
		<ListDialog title={title} region={region} onClose={onClose}>
			<Board comparison={comparison} />
		</ListDialog>
	);
}
