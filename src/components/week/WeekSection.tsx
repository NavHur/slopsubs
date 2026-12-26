import { Effect } from "effect";
import { type Ref, useMemo } from "react";
import { leaderboards } from "#/data";
import type { BenchmarkId } from "#/domain/enums";
import { byPrice } from "#/domain/pay-off";
import {
	type RankedRecommendation as Ranked,
	recommendPlans,
} from "#/domain/recommend";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import {
	type FitInputs,
	type FitSearch,
	fitWorkload,
	planValues,
} from "#/lib/fit";
import { type PlanVerdict, verdictBasis } from "#/lib/verdictCopy";
import {
	type ChartPick,
	chartPick,
	type ChartSelection,
	isPickShown,
} from "#/lib/weekCharts";
import {
	leftOut,
	showInChartsLabel,
	type WeekAnswer,
	weekAnswer,
} from "#/lib/weekCopy";
import { stripEnd } from "#/lib/weekStrip";
import { PromoToggle } from "../PromoToggle";
import { Answer } from "./Answer";
import { OtherPlans } from "./OtherPlans";
import { EmptyStrip, PriceStrip } from "./PriceStrip";
import { Question } from "./Question";
import { useSettledText } from "./useSettledText";
import { useWeek, type WeekHandle } from "./useWeek";
import type { WeekPatch } from "./useWeekFit";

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
	onPromosChange: (promos: boolean) => void;
	plans?: ReturnType<typeof planValues>;
	/** The URL's week; unset opens the example. */
	fit: FitSearch | undefined;
	onChange: (patch: WeekPatch) => void;
	charts: ChartsAction;
};

/**
 * A week of work and what covers it: the question, the strip that sizes the
 * week, the cheapest answer, then every other plan as far as its cap goes.
 */
export function WeekSection(props: WeekProps) {
	const { benchmark, promos, plans = planValues(promos) } = props;
	const { inputs, unit, change, measureIn } = useWeek(props);
	const result = useWeekResult({ benchmark, plans, inputs });
	const benchmarkName = BENCHMARK_VIEWS[benchmark].tabLabel;
	const answer = weekAnswer(result, inputs, benchmarkName);
	return (
		<>
			<Question
				inputs={inputs}
				unit={unit}
				largest={
					result.kind === "ranked"
						? stripEnd(result, inputs.amount)
						: inputs.amount
				}
				onChange={change}
				onUnitChange={measureIn}
			/>
			{result.kind === "ranked" ? (
				<PriceStrip
					result={result}
					inputs={inputs}
					benchmarkName={benchmarkName}
					onAmount={(amount) => change({ amount })}
				/>
			) : (
				<EmptyStrip />
			)}
			<Answer answer={answer} any={inputs.any} />
			<SpokenAnswer answer={answer} />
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

function useWeekResult({
	benchmark,
	plans,
	inputs,
}: {
	benchmark: BenchmarkId;
	plans: ReturnType<typeof planValues>;
	inputs: FitInputs;
}) {
	const { models: points } = leaderboards[benchmark];
	return useMemo(
		() =>
			Effect.runSync(
				recommendPlans({ plans, points, workload: fitWorkload(inputs) }),
			),
		[points, plans, inputs],
	);
}

/** The answer in full and what it rests on, announced when it changes and has
 * settled. */
function SpokenAnswer({
	answer: { name, sentence, verdict },
}: {
	answer: WeekAnswer;
}) {
	const { lead, stressed, tail } = sentence;
	const answer = `${name} ${lead}${stressed}${tail}`;
	const said = useSettledText(
		verdict ? `${answer} ${verdictBasis(verdict)}` : answer,
	);
	return <output className="sr-only">{said}</output>;
}

/** The sized plans besides the answer's, cheapest first. */
function otherPlans(
	{ fits, short }: Ranked,
	answered: PlanVerdict | null,
): PlanVerdict[] {
	const sized: PlanVerdict[] = [...fits, ...short];
	const others = sized.filter(({ plan }) => plan.id !== answered?.plan.id);
	return [...others].sort(byPrice);
}

function RankedPlans({
	result,
	answer,
	inputs,
	promos,
	onPromosChange,
	charts,
}: Pick<WeekProps, "promos" | "onPromosChange" | "charts"> & {
	result: Ranked;
	answer: WeekAnswer;
	inputs: FitInputs;
}) {
	const others = otherPlans(result, answer.verdict);
	const pick = chartPick(result, inputs);
	return (
		<>
			{(answer.verdict !== null || others.length > 0) && (
				<OtherPlans plans={others} any={inputs.any}>
					<PromoToggle promos={promos} onChange={onPromosChange} />
					{pick && (
						<button
							type="button"
							onClick={() => charts.onShow(pick)}
							className="action min-h-11 text-left text-16md"
						>
							{showInChartsLabel(pick, isPickShown(pick, charts.shown))}
						</button>
					)}
				</OtherPlans>
			)}
			<LeftOut lines={leftOut(result, inputs)} />
		</>
	);
}

/** The plans the answer doesn't weigh, and why. */
function LeftOut({ lines }: { lines: readonly string[] }) {
	if (lines.length === 0) return null;
	return (
		<section aria-labelledby="left-out" className="wrap pt-8">
			<h2 id="left-out" className="text-20md font-black">
				Left out
			</h2>
			<ul className="mt-2 flex max-w-[72ch] flex-col gap-1.5 text-15md leading-snug">
				{lines.map((line) => (
					<li key={line}>{line}</li>
				))}
			</ul>
		</section>
	);
}
