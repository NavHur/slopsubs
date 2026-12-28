import { cn } from "cn";
import type { CSSProperties, ReactNode } from "react";
import type { Plan } from "#/domain/model";
import type { CapBasis } from "#/domain/recommend";
import { columnVerdict } from "#/lib/columnCopy";
import type { Column } from "#/lib/lineup";
import { CAP_LABEL, markedPrice, promotedUntil } from "#/lib/verdictCopy";
import {
	type ColumnRoom,
	roomWords,
	type SizeColumn,
	type SizedPlan,
	type WeekTable,
} from "#/lib/weekTable";
import type { Comparison } from "../page/useComparison";

const SHOWN = {
	any: "",
	phone: "@max-[21rem]/sizes:hidden",
	tablet: "@max-[44rem]/sizes:hidden",
	desktop: "@max-[58rem]/sizes:hidden",
} satisfies Record<ColumnRoom, string>;

type TableProps = { table: WeekTable; comparison: Comparison };

/** The plans' boxes as the week grows: a row for each listed plan, the compared
 * ones first, and a column for each size of week, whose cheapest box is marked. */
export function PlansTable({
	table,
	comparison,
	children,
}: TableProps & {
	/** What heads a column: its size, as a link to that week. */
	children: (column: SizeColumn) => ReactNode;
}) {
	const { columns } = table;
	return (
		<table className="sizes tabular-nums">
			<caption className="sr-only">
				How much of each plan&apos;s box a week takes, by the size of the week
			</caption>
			<SizeHeads columns={columns}>{children}</SizeHeads>
			<ComparedRows table={table} comparison={comparison} />
			<OtherRows table={table} comparison={comparison} />
			{comparison.api && (
				<tfoot>
					<PerToken columns={columns} />
				</tfoot>
			)}
		</table>
	);
}

function ComparedRows({ table, comparison }: TableProps) {
	const { columns } = comparison;
	return (
		<PlanGroup title="Compared plans" size={columns.length}>
			{columns.map((column) => (
				<ComparedRow
					key={column.plan.id}
					column={column}
					sizes={table.columns}
					comparison={comparison}
				/>
			))}
		</PlanGroup>
	);
}

function OtherRows({
	table: { columns, others },
	comparison: { week },
}: TableProps) {
	return (
		<PlanGroup title="Every other plan" size={others.length}>
			{others.map((sized) => (
				<SizedRow
					key={sized.plan.id}
					sized={sized}
					columns={columns}
					owned={sized.plan.id === week.inputs.have}
				/>
			))}
		</PlanGroup>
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
		<thead>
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
		</thead>
	);
}

/** Rows under a name of their own; none without any. */
function PlanGroup({
	title,
	size,
	children,
}: {
	title: string;
	/** How many rows it has. */
	size: number;
	children: ReactNode;
}) {
	if (size === 0) return null;
	return (
		<tbody>
			<tr className="size-group">
				<th scope="rowgroup" className="display">
					{title}
				</th>
			</tr>
			{children}
		</tbody>
	);
}

/** A compared plan: its boxes, or why it has none. */
function ComparedRow({
	column,
	sizes,
	comparison: { week, result },
}: {
	column: Column;
	sizes: readonly SizeColumn[];
	comparison: Comparison;
}) {
	const { inputs } = week;
	const owned = column.plan.id === inputs.have;
	if (column.kind === "sized")
		return <SizedRow sized={column.verdict} columns={sizes} owned={owned} />;
	return (
		<tr>
			<PlanHead plan={column.plan} owned={owned}>
				<span className="block">{columnVerdict(column, result, inputs)}</span>
			</PlanHead>
		</tr>
	);
}

function PlanHead({
	plan,
	owned,
	children,
}: {
	plan: Plan;
	/** Whether the visitor pays for it. */
	owned: boolean;
	children: ReactNode;
}) {
	return (
		<th scope="row" className={cn(owned && "boxed")}>
			<b className="size-price display">{markedPrice(plan)}</b>{" "}
			<span className="block font-bold">{plan.label}</span>
			{children}
			{owned && <b className="block">You pay for this</b>}
		</th>
	);
}

function SizedRow({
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
			<PlanHead plan={plan} owned={owned}>
				<span className="sr-only">, {CAP_LABEL[basis]}</span>
				{promo && <span className="block">{promo}</span>}
			</PlanHead>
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
			{columns.map((column) => (
				<PerTokenCell key={column.amount} column={column} />
			))}
		</tr>
	);
}

function PerTokenCell({
	column: { room, cheapest, perToken },
}: {
	column: SizeColumn;
}) {
	const isCheapest = cheapest === "api";
	return (
		<td className={SHOWN[room]}>
			<b className={cn(isCheapest && "plank px-1.5")}>{perToken}</b>
			{isCheapest && (
				<span className="sr-only">, less than any plan that holds it</span>
			)}
		</td>
	);
}
