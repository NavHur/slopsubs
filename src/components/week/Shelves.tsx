import { type CSSProperties, Fragment, type ReactNode, useState } from "react";
import {
	packShelves,
	type Shelf,
	shelfBoxes,
	shelfFinding,
	shelfPlaces,
} from "#/lib/shelf";
import { type PlanVerdict, starNote } from "#/lib/verdictCopy";
import { PlanDetails, PlanPromotions } from "./PlanDetails";
import { ShelfItem } from "./ShelfItem";

type Marked = {
	/** The plan that answers the week. */
	answer: PlanVerdict | null;
	/** The id of the plan the visitor pays for. */
	have: string | null;
	/** Whether each plan's model was picked for it, by "Any flagship". */
	any: boolean;
};

/** Every plan that can be sized, as boxes at one scale, cheapest first. */
export function Shelves({
	plans,
	leftOut,
	children,
	...marked
}: Marked & {
	plans: readonly PlanVerdict[];
	/** The plans that aren't on a shelf, a line for each reason. */
	leftOut: readonly string[];
	/** What the shelves can be changed or used with. */
	children: ReactNode;
}) {
	const some = plans.length > 0;
	return (
		<section
			aria-labelledby="shelves"
			className="wrap pt-9 sm:pt-12 lg:pt-[6.5rem]"
		>
			<div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-3">
				<h2
					id="shelves"
					className="display max-w-[22ch] text-44md text-balance lg:text-64md"
				>
					{some
						? shelfFinding(plans, marked.answer)
						: "No box to put on a shelf"}
				</h2>
				{some && (
					<p className="max-w-[58ch] text-18md leading-[1.35] lg:text-20md">
						Every box is drawn to one scale, as large as its plan&apos;s weekly
						cap. The red square in its corner is your week, and it fills a box
						that is too small. Dashed edges are estimated sizes, solid ones
						published or measured. Press a box to see what its size rests on.
					</p>
				)}
			</div>
			<div className="mt-3 flex flex-wrap items-center gap-x-8">{children}</div>
			{some && <PlanShelves plans={plans} {...marked} />}
			<LeftOut lines={leftOut} star={starNote(plans.map((p) => p.plan))} />
		</section>
	);
}

function PlanShelves({
	plans,
	...marked
}: Marked & { plans: readonly PlanVerdict[] }) {
	const [open, setOpen] = useState<string | null>(null);
	return (
		<div className="shelves mt-2 flex flex-col lg:mt-7 lg:gap-y-7">
			{packShelves(shelfBoxes(plans)).map((shelf) => (
				<PlanShelf
					key={shelf.boxes[0].verdict.plan.id}
					shelf={shelf}
					open={open}
					onPress={(id) => setOpen(id === open ? null : id)}
					{...marked}
				/>
			))}
		</div>
	);
}

function PlanShelf({
	shelf,
	open,
	onPress,
	answer,
	have,
	any,
}: Marked & {
	shelf: Shelf;
	/** The plan whose details are shown. */
	open: string | null;
	onPress: (id: string) => void;
}) {
	const columns: CSSProperties & Record<"--columns", string> = {
		"--columns": shelfPlaces(shelf)
			.map((part) => `${part * 100}%`)
			.join(" "),
	};
	return (
		<ul className="shelf" style={columns}>
			{shelf.boxes.map((box) => {
				const { plan } = box.verdict;
				return (
					<Fragment key={plan.id}>
						<ShelfItem
							box={box}
							answers={plan.id === answer?.plan.id}
							owned={plan.id === have}
							open={plan.id === open}
							onPress={() => onPress(plan.id)}
						/>
						{plan.id === open && <PlanPanel verdict={box.verdict} any={any} />}
					</Fragment>
				);
			})}
		</ul>
	);
}

/** What the pressed box's size rests on, under its shelf. */
function PlanPanel({ verdict, any }: { verdict: PlanVerdict; any: boolean }) {
	return (
		<li className="shelf-open border-b-(length:--edge) border-fg py-4 lg:px-2.5">
			<b className="text-24md">{verdict.plan.label}</b>
			<PlanDetails verdict={verdict} any={any} className="mt-1" />
			<div className="mt-1.5 max-w-[76ch] text-18md leading-[1.35]">
				<PlanPromotions verdict={verdict} />
			</div>
		</li>
	);
}

/** The plans no shelf holds, and why, over what a starred price means. */
function LeftOut({
	lines,
	star,
}: {
	lines: readonly string[];
	star: string | null;
}) {
	return (
		<div className="mt-6 max-w-[92ch] text-17md leading-[1.35] lg:text-18md">
			{lines.length > 0 && (
				<h3 className="text-20md font-bold">Not on these shelves</h3>
			)}
			{lines.map((line) => (
				<p key={line} className="mt-1">
					{line}
				</p>
			))}
			{star && <p className="mt-3">{star}</p>}
		</div>
	);
}
