import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import type { RankedRecommendation as Ranked } from "#/domain/recommend";
import { type FitInputs, OPENING_FIT } from "#/lib/fit";
import { formatCount, formatShortCost } from "#/lib/format";
import { leftOut } from "#/lib/leftOut";
import { starNote } from "#/lib/verdictCopy";
import { linkSearch, type ViewSearch } from "#/lib/view";
import {
	formatWeek,
	noPlanLine,
	onlyEffortNote,
	uncountedNote,
} from "#/lib/weekCopy";
import { type SizeColumn, weekTable } from "#/lib/weekTable";
import type { Comparison } from "../page/useComparison";
import { PromoToggle } from "../PromoToggle";
import { Announced } from "../week/Announced";
import { PlansTable } from "./PlansTable";

type PlansProps = { view: ViewSearch; comparison: Comparison };

/** The plans against a range of sizes of week, the visitor's own among them,
 * the compared ones first, and under them the names of those that this week
 * leaves out. */
export function PlansSection({ view, comparison }: PlansProps) {
	const { result, week, benchmarkName, said } = comparison;
	return (
		<>
			<Announced
				text={`${formatWeek(week.inputs, benchmarkName)}. ${said.title} ${said.note}`}
			/>
			{result.kind === "ranked" && result.reaches.length > 0 ? (
				<SizedPlans view={view} comparison={comparison} result={result} />
			) : (
				<Unsized comparison={comparison} />
			)}
		</>
	);
}

/** A week that no plan can be sized for, or that has no price, and the plans
 * left out of it. */
function Unsized({
	comparison: { result, week, said },
}: {
	comparison: Comparison;
}) {
	const { inputs } = week;
	const [sentence, notes] =
		result.kind === "ranked"
			? [noPlanLine(result, inputs), leftOut(result, inputs)]
			: [`${said.title} ${said.note}`, []];
	return (
		<div className="wrap flex flex-col gap-1.5 pt-6 pb-16 text-17md leading-[1.35] lg:text-18md">
			<p className="text-24md font-bold">{sentence}</p>
			{notes.map((note) => (
				<p key={note} className="max-w-[76ch]">
					{note}
				</p>
			))}
		</div>
	);
}

function SizedPlans({
	view,
	comparison,
	result,
}: PlansProps & { result: Ranked }) {
	const { api, benchmarkName, columns, promos, countPromos } = comparison;
	const { inputs } = comparison.week;
	const table = useMemo(
		() => weekTable(inputs, result, { compared: columns, showsApi: api }),
		[inputs, result, columns, api],
	);
	const listed = [...columns, ...table.others].map(({ plan }) => plan);
	const notes = [
		onlyEffortNote(result),
		uncountedNote(result, inputs, benchmarkName),
		...leftOut(result, inputs, listed),
		starNote(listed),
	];
	return (
		<div className="wrap sizes-room">
			<PlansTable table={table} comparison={comparison}>
				{(column) => (
					<SizeLink view={view} column={column} unit={inputs.unit} />
				)}
			</PlansTable>
			<div className="flex max-w-[76ch] flex-col gap-1.5 pt-6 pb-16 text-17md leading-[1.35] lg:text-18md">
				<PromoToggle promos={promos} onChange={countPromos} />
				{notes.map((note) => note && <p key={note}>{note}</p>)}
			</div>
		</div>
	);
}

/** A size of week, which opens it on the front page. */
function SizeLink({
	view,
	column: { amount, own },
	unit,
}: {
	view: ViewSearch;
	column: SizeColumn;
	unit: FitInputs["unit"];
}) {
	const fit = own ? view.fit : { ...(view.fit ?? OPENING_FIT), amount };
	const dollars = unit === "apiUsd";
	return (
		<>
			<Link
				to="/"
				search={{ ...linkSearch(view), fit, chart: undefined, pin: undefined }}
				className="size-link display"
			>
				{dollars ? formatShortCost(amount) : formatCount(amount)}
				<span className="sr-only">
					{dollars ? " of work" : " tasks"} a week
				</span>
			</Link>
			{own && <b className="mt-0.5 block text-15md">your week</b>}
		</>
	);
}
