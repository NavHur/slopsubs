import { cn } from "cn";
import type { CSSProperties, ReactNode } from "react";
import type { CapBasis } from "#/domain/recommend";
import { promotedUntil } from "#/lib/shelf";
import { CAP_LABEL, markedPrice } from "#/lib/verdictCopy";
import {
	type ColumnRoom,
	roomWords,
	type SizeColumn,
	type SizedPlan,
	type WeekTable,
} from "#/lib/weekTable";

const SHOWN = {
	any: "",
	phone: "max-xs:hidden",
	tablet: "max-md:hidden",
	desktop: "max-xl:hidden",
} satisfies Record<ColumnRoom, string>;

/** Every plan's box as the week grows: a row for each plan, and a column for
 * each size of week, whose cheapest box is marked. */
export function PlansTable({
	table: { columns, plans },
	have,
	children,
}: {
	table: WeekTable;
	/** The id of the plan the visitor pays for. */
	have: string | null;
	/** What heads a column: its size, as a link to that week. */
	children: (column: SizeColumn) => ReactNode;
}) {
	return (
		<table className="sizes tabular-nums">
			<caption className="sr-only">
				How much of each plan&apos;s box a week takes, by the size of the week
			</caption>
			<thead>
				<SizeHeads columns={columns}>{children}</SizeHeads>
			</thead>
			<tbody>
				{plans.map((sized) => (
					<PlanRow
						key={sized.plan.id}
						sized={sized}
						columns={columns}
						owned={sized.plan.id === have}
					/>
				))}
			</tbody>
			<tfoot>
				<PerToken columns={columns} />
			</tfoot>
		</table>
	);
}

function SizeHeads({
	columns,
	children,
}: {
	columns: readonly SizeColumn[];
	children: (column: SizeColumn) => ReactNode;
}) {
	return (
		<tr>
			<th scope="col">Plan</th>
			{columns.map((column) => (
				<th
					key={column.amount}
					scope="col"
					className={cn(SHOWN[column.room], column.own && "week")}
				>
					{children(column)}
				</th>
			))}
		</tr>
	);
}

function PlanRow({
	sized,
	columns,
	owned,
}: {
	sized: SizedPlan;
	columns: readonly SizeColumn[];
	owned: boolean;
}) {
	const { plan, basis, weeks } = sized;
	const promo = promotedUntil(sized);
	return (
		<tr>
			<th scope="row" className={cn(owned && "boxed")}>
				<b className="display text-28md lg:text-36md">{markedPrice(plan)}</b>{" "}
				<span className="block font-bold">{plan.label}</span>
				<span className="sr-only">, {CAP_LABEL[basis]}</span>
				{promo && <span className="block">{promo}</span>}
				{owned && <b className="block">You pay for this</b>}
			</th>
			{columns.map(({ amount, room, cheapest, ownWeeks }) => (
				<td key={amount} className={SHOWN[room]}>
					<Gauge
						weeks={weeks / ownWeeks}
						basis={basis}
						marked={cheapest === plan.id}
					/>
				</td>
			))}
		</tr>
	);
}

/** A plan's box with one size of week in it. */
function Gauge({
	weeks,
	basis,
	marked,
}: {
	/** How many weeks of that size the box holds. */
	weeks: number;
	basis: CapBasis;
	/** Whether it is the cheapest that holds the week. */
	marked: boolean;
}) {
	const style: CSSProperties & Record<"--used", number> = {
		"--used": Math.min(1, 1 / weeks),
	};
	return (
		<span
			data-estimated={basis === "estimated" || undefined}
			className="gauge"
			style={style}
		>
			<span className={cn(marked && "plank px-1.5")}>{roomWords(weeks)}</span>
			{marked && (
				<span className="sr-only">, the cheapest box that holds it</span>
			)}
		</span>
	);
}

/** What each week costs with no plan at all. */
function PerToken({ columns }: { columns: readonly SizeColumn[] }) {
	return (
		<tr>
			<th scope="row">
				<b>Pay per token</b>, a month
			</th>
			{columns.map(({ amount, room, cheapest, perToken }) => (
				<td key={amount} className={SHOWN[room]}>
					<b className={cn(cheapest === "api" && "plank px-1.5")}>{perToken}</b>
					{cheapest === "api" && (
						<span className="sr-only">, less than any plan that holds it</span>
					)}
				</td>
			))}
		</tr>
	);
}
