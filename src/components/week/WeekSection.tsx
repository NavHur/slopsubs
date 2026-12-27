import type { ReactNode, Ref } from "react";
import { leaderboards } from "#/data";
import type { BenchmarkId } from "#/domain/enums";
import type { RankedRecommendation as Ranked } from "#/domain/recommend";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import {
	type FitInputs,
	type FitSearch,
	fitWorkload,
	planValues,
} from "#/lib/fit";
import { leftOut } from "#/lib/leftOut";
import { type OwnPlanAdvice, ownPlanAdvice } from "#/lib/ownPlan";
import { shelvedPlans } from "#/lib/shelf";
import { verdictBasis } from "#/lib/verdictCopy";
import {
	type ChartPick,
	chartPick,
	type ChartSelection,
	isPickShown,
} from "#/lib/weekCharts";
import { showInChartsLabel, type WeekAnswer, weekAnswer } from "#/lib/weekCopy";
import { PromoToggle } from "../PromoToggle";
import { ANSWER_ID } from "./AnswerBox";
import { AnswerPlank } from "./AnswerPlank";
import { MoneyWords } from "./MoneyWords";
import { Shelves } from "./Shelves";
import { useSettledText } from "./useSettledText";
import { useWeek, type WeekHandle } from "./useWeek";
import type { WeekPatch } from "./useWeekFit";
import { useWeekResult } from "./useWeekResult";
import { WeekEditor } from "./WeekEditor";

/** How the answer reaches the charts: what they show, and a way to set it. */
export type ChartsAction = {
	shown: ChartSelection;
	onShow: (pick: ChartPick) => void;
};

type WeekProps = {
	ref?: Ref<WeekHandle>;
	benchmark: BenchmarkId;
	/** Whether plans are valued with their usage promotions. */
	promos: boolean;
	plans?: ReturnType<typeof planValues>;
	/** The URL's week; unset opens the example. */
	fit: FitSearch | undefined;
	onChange: (patch: WeekPatch) => void;
	charts: ChartsAction;
	/** Where else the shelves lead. */
	children?: ReactNode;
};

/**
 * A week of work and the box that holds it: the cheapest plan, with the week in
 * it and the words that change that week, then every plan's box on a shelf.
 */
export function WeekSection(props: WeekProps) {
	const { benchmark, promos, plans = planValues(promos) } = props;
	const week = useWeek(props);
	const { inputs, change } = week;
	const result = useWeekResult({ benchmark, plans, inputs });
	const own = plans.find(({ plan }) => plan.id === inputs.have) ?? null;
	const advice =
		own && result.kind === "ranked"
			? ownPlanAdvice({
					own,
					points: leaderboards[benchmark].models,
					workload: fitWorkload(inputs),
					result,
				})
			: null;
	const benchmarkName = BENCHMARK_VIEWS[benchmark].tabLabel;
	const answer = weekAnswer(result, inputs, benchmarkName);
	const money = (
		<MoneyWords
			inputs={inputs}
			own={own?.plan ?? null}
			advice={advice}
			onChange={change}
		/>
	);
	return (
		<>
			<section aria-labelledby={ANSWER_ID}>
				<WeekEditor
					week={week}
					answer={answer}
					result={result}
					benchmarkName={benchmarkName}
				/>
				<AnswerPlank answer={answer} any={inputs.any}>
					{money}
				</AnswerPlank>
			</section>
			<SpokenAnswer answer={answer} advice={advice} />
			{result.kind === "ranked" && (
				<RankedPlans
					{...props}
					result={result}
					answer={answer}
					inputs={inputs}
				/>
			)}
		</>
	);
}

/** The answer in full, what it costs and rests on, and what that means for the
 * plan already paid for: announced when it changes and has settled. */
function SpokenAnswer({
	answer: { sentence, price, verdict },
	advice,
}: {
	answer: WeekAnswer;
	advice: OwnPlanAdvice | null;
}) {
	const said = useSettledText(
		[
			sentence,
			price && `${price.amount} ${price.period}.`,
			verdict && verdictBasis(verdict),
			advice?.call,
			advice?.reason,
		]
			.filter(Boolean)
			.join(" "),
	);
	return <output className="sr-only">{said}</output>;
}

function RankedPlans({
	result,
	answer: { verdict },
	inputs,
	promos,
	onChange,
	charts,
	children,
}: Pick<WeekProps, "promos" | "onChange" | "charts" | "children"> & {
	result: Ranked;
	answer: WeekAnswer;
	inputs: FitInputs;
}) {
	const pick = chartPick(result, inputs);
	return (
		<Shelves
			plans={shelvedPlans(result, verdict)}
			answer={verdict}
			have={inputs.have}
			any={inputs.any}
			leftOut={leftOut(result, inputs)}
		>
			<PromoToggle
				promos={promos}
				onChange={(counted) => onChange({ promos: counted })}
			/>
			{pick && (
				<button
					type="button"
					onClick={() => charts.onShow(pick)}
					className="action min-h-11 text-left text-18md"
				>
					{showInChartsLabel(pick, isPickShown(pick, charts.shown))}
				</button>
			)}
			{children}
		</Shelves>
	);
}
