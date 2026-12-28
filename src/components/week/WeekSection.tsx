import type { ReactNode, Ref } from "react";
import { leaderboards } from "#/data";
import type { BenchmarkId } from "#/domain/enums";
import type {
	RankedRecommendation as Ranked,
	Recommendation,
} from "#/domain/recommend";
import type { PlanValue } from "#/domain/value";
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
import {
	formatWeek,
	showInChartsLabel,
	type WeekAnswer,
	weekAnswer,
} from "#/lib/weekCopy";
import { PromoToggle } from "../PromoToggle";
import { Announced } from "./Announced";
import { ANSWER_ID } from "./AnswerBox";
import { AnswerPlank } from "./AnswerPlank";
import { MoneyWords } from "./MoneyWords";
import { Shelves } from "./Shelves";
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
	const advice = adviceOn(own, result, { benchmark, inputs });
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
				<AnswerPlank week={week} answer={answer}>
					{money}
				</AnswerPlank>
			</section>
			<SpokenAnswer
				week={formatWeek(inputs, benchmarkName)}
				answer={answer}
				advice={advice}
			/>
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

/** Whether to keep the plan already paid for, or why an unpriced week can't
 * tell; null without a plan. */
function adviceOn(
	own: PlanValue | null,
	result: Recommendation,
	{ benchmark, inputs }: { benchmark: BenchmarkId; inputs: FitInputs },
): OwnPlanAdvice | null {
	if (!own) return null;
	if (result.kind === "unpriced")
		return {
			call: null,
			reason: "Your week has no price, so we can't say whether it fits.",
		};
	return ownPlanAdvice({
		own,
		points: leaderboards[benchmark].models,
		workload: fitWorkload(inputs),
		result,
	});
}

/** The week and its answer in full, what that costs and rests on, and what it
 * means for the plan already paid for. */
function SpokenAnswer({
	week,
	answer: { sentence, price, verdict },
	advice,
}: {
	week: string;
	answer: WeekAnswer;
	advice: OwnPlanAdvice | null;
}) {
	const words = [
		`${week}.`,
		sentence,
		price && `${price.amount} ${price.period}.`,
		verdict && verdictBasis(verdict),
		advice?.call,
		advice?.reason,
	];
	return <Announced text={words.filter(Boolean).join(" ")} />;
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
			plans={shelvedPlans(result, verdict, inputs.have)}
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
