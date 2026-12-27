import { cn } from "cn";
import type { CSSProperties, ReactNode } from "react";
import type { Plan } from "#/domain/model";
import { formatShortCost } from "#/lib/format";
import { promotedUntil } from "#/lib/shelf";
import { CAP_LABEL, markedPrice, type PlanVerdict } from "#/lib/verdictCopy";
import {
	type ColumnRoom,
	roomWords,
	type SizeColumn,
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
		<table className="sizes">
			<caption className="sr-only">
				How much of each plan&apos;s box a week takes, by the size of the week
			</caption>
			<thead>
				<SizeHeads columns={columns}>{children}</SizeHeads>
			</thead>
			<tbody>
				{plans.map((plan) => (
					<PlanRow
						key={plan.id}
						plan={plan}
						columns={columns}
						owned={plan.id === have}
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
	plan,
	columns,
	owned,
}: {
	plan: Plan;
	columns: readonly SizeColumn[];
	owned: boolean;
}) {
	const box = columns[0].boxes.get(plan.id);
	const promo = box && promotedUntil(box);
	return (
		<tr>
			<th scope="row" className={cn(owned && "boxed")}>
				<b className="display text-28md lg:text-36md">{markedPrice(plan)}</b>{" "}
				<span className="block font-bold">{plan.label}</span>
				{box && <span className="sr-only">, {CAP_LABEL[box.basis]}</span>}
				{promo && <span className="block">{promo}</span>}
				{owned && <b className="block">You pay for this</b>}
			</th>
			{columns.map(({ amount, room, cheapest, boxes }) => (
				<td key={amount} className={SHOWN[room]}>
					<Gauge verdict={boxes.get(plan.id)} marked={cheapest === plan.id} />
				</td>
			))}
		</tr>
	);
}

/** A plan's box with one size of week in it. */
function Gauge({
	verdict,
	marked,
}: {
	verdict: PlanVerdict | undefined;
	/** Whether it is the cheapest that holds the week. */
	marked: boolean;
}) {
	if (!verdict) return null;
	const style: CSSProperties & Record<"--used", number> = {
		"--used": Math.min(1, 1 / verdict.weeks),
	};
	return (
		<span
			data-estimated={verdict.basis === "estimated" || undefined}
			className="gauge"
			style={style}
		>
			<span className={cn(marked && "plank px-1.5")}>{roomWords(verdict)}</span>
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
			{columns.map(({ amount, room, cheapest, apiUsdPerMonth }) => (
				<td key={amount} className={SHOWN[room]}>
					<b className={cn(cheapest === "api" && "plank px-1.5")}>
						{formatShortCost(apiUsdPerMonth)}
					</b>
					{cheapest === "api" && (
						<span className="sr-only">, less than any plan that holds it</span>
					)}
				</td>
			))}
		</tr>
	);
}
