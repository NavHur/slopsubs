import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import type {
	RankedRecommendation as Ranked,
	Recommendation,
} from "#/domain/recommend";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { type FitInputs, OPENING_FIT, planValues } from "#/lib/fit";
import { formatCount, formatShortCost } from "#/lib/format";
import { leftOut } from "#/lib/leftOut";
import { starNote } from "#/lib/verdictCopy";
import { linkSearch, type ViewSearch } from "#/lib/view";
import { formatWeek, onlyEffortNote, weekAnswer } from "#/lib/weekCopy";
import { type SizeColumn, weekTable } from "#/lib/weekTable";
import { PromoToggle } from "../PromoToggle";
import { Announced } from "../week/Announced";
import { useWeek } from "../week/useWeek";
import { useWeekResult } from "../week/useWeekResult";
import { WeekEditor } from "../week/WeekEditor";
import { WeekHelp } from "../week/WeekHelp";
import { PlansTable } from "./PlansTable";

type PlansProps = {
	view: ViewSearch;
	onChange: (patch: Partial<ViewSearch>) => void;
};

/** The visitor's week, on the red, over every plan against every size of it.
 * Their budget is out of sight here, so it doesn't count. */
export function PlansSection(props: PlansProps) {
	const { benchmark, promos, fit } = props.view;
	const plans = planValues(promos);
	const week = useWeek({ benchmark, fit, onChange: props.onChange });
	const inputs = useMemo(
		() => ({ ...week.inputs, budget: null }),
		[week.inputs],
	);
	const result = useWeekResult({ benchmark, plans, inputs });
	const benchmarkName = BENCHMARK_VIEWS[benchmark].tabLabel;
	const { sentence } = weekAnswer(result, inputs, benchmarkName);
	return (
		<div className="pt-6 lg:pt-8">
			<WeekEditor
				week={week}
				answer={null}
				result={result}
				benchmarkName={benchmarkName}
			/>
			<div className="wrap pt-3 text-18md leading-[1.35]">
				<WeekHelp week={week} />
			</div>
			<Announced text={`${formatWeek(inputs, benchmarkName)}. ${sentence}`} />
			{result.kind === "ranked" && result.reaches.length > 0 ? (
				<SizedPlans {...props} result={result} inputs={inputs} />
			) : (
				<Unsized result={result} inputs={inputs} sentence={sentence} />
			)}
		</div>
	);
}

/** A week that no plan can be sized for, or that has no price, and the plans
 * left out of it. */
function Unsized({
	result,
	inputs,
	sentence,
}: {
	result: Recommendation;
	inputs: FitInputs;
	sentence: string;
}) {
	const notes = result.kind === "ranked" ? leftOut(result, inputs) : [];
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
	onChange,
	result,
	inputs,
}: PlansProps & { result: Ranked; inputs: FitInputs }) {
	const table = useMemo(() => weekTable(inputs, result), [inputs, result]);
	const notes = [
		onlyEffortNote(result),
		...leftOut(result, inputs),
		starNote(table.plans.map(({ plan }) => plan)),
	];
	return (
		<div className="wrap @container">
			<PlansTable table={table} have={inputs.have}>
				{(column) => (
					<SizeLink view={view} column={column} unit={inputs.unit} />
				)}
			</PlansTable>
			<div className="flex max-w-[76ch] flex-col gap-1.5 pt-6 pb-16 text-17md leading-[1.35] lg:text-18md">
				<PromoToggle
					promos={view.promos}
					onChange={(promos) => onChange({ promos })}
				/>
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
				className="inline-block min-h-6 display text-20md underline decoration-2 underline-offset-4 hover:decoration-4 sm:text-24md lg:text-28md"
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
