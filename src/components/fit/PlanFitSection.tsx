import { Effect } from "effect";
import { useMemo, useRef, useState } from "react";
import { leaderboards } from "#/data";
import type { BenchmarkId } from "#/domain/enums";
import { recommendPlans } from "#/domain/recommend";
import { BENCHMARK_VIEWS } from "#/lib/benchmarks";
import { type FitSearch, fitInputs, fitWorkload, planValues } from "#/lib/fit";
import {
	advanced,
	answered,
	entered,
	type QuestionScreen,
	type QuizProgress,
	quizScreen,
	restarted,
	wentBack,
} from "#/lib/fitQuiz";
import { SECTION_NAMES } from "#/lib/view";
import { QuizQuestion } from "./QuizQuestion";
import { type ChartsAction, QuizResult } from "./QuizResult";

/** The quiz's screen, and the moves between its questions and its result. */
function useQuizFlow(
	fit: FitSearch | undefined,
	onChange: (fit: FitSearch) => void,
) {
	const [progress, setProgress] = useState<QuizProgress | null>(null);
	const [current, setFinished] = useFinishedFit(fit);
	const titleRef = useRef<HTMLHeadingElement>(null);
	// Between the quiz and its result the focused control goes away; the
	// title stays, so focus waits there.
	function show(shown: QuizProgress | null) {
		setProgress(shown);
		titleRef.current?.focus({ preventScroll: true });
	}
	function next(question: QuestionScreen) {
		const step = advanced(question);
		if (step.kind === "finished") {
			setFinished(step.fit);
			onChange(step.fit);
			show(null);
		} else if (step.kind === "question") setProgress(step.progress);
	}
	function back(question: QuestionScreen) {
		const previous = wentBack(question);
		if (previous) setProgress(previous);
		else show(null);
	}
	const screen = quizScreen(current, progress);
	return { screen, current, titleRef, setProgress, show, next, back };
}

/**
 * "Which plan fits": a three-question quiz about the visitor's week, then the
 * cheapest plan that covers it beside paying per token. `fit` is the URL's
 * param: set once the quiz is finished, and on shared links. `charts` links
 * the result to the charts below it.
 */
export function PlanFitSection({
	benchmark,
	promos,
	plans = planValues(promos),
	fit,
	onChange,
	charts,
}: {
	benchmark: BenchmarkId;
	/** Whether plans are valued with their usage promotions. */
	promos: boolean;
	plans?: ReturnType<typeof planValues>;
	fit: FitSearch | undefined;
	onChange: (fit: FitSearch) => void;
	charts: ChartsAction;
}) {
	const quiz = useQuizFlow(fit, onChange);
	const { screen, current, titleRef } = quiz;
	return (
		<section
			id="plan-fit"
			aria-labelledby="plan-fit-title"
			className="flex scroll-mt-(--sticky-h) flex-col px-4 pt-5 pb-8 sm:px-7"
		>
			<h2
				ref={titleRef}
				id="plan-fit-title"
				tabIndex={-1}
				className="mb-5 text-17md font-semibold outline-none"
			>
				{SECTION_NAMES["plan-fit"]}
			</h2>
			{screen.kind === "question" ? (
				<Question
					screen={screen}
					quiz={quiz}
					benchmarkName={BENCHMARK_VIEWS[benchmark].tabLabel}
				/>
			) : (
				<Answer
					benchmark={benchmark}
					plans={plans}
					fit={current}
					onChangeAnswers={() => quiz.show(restarted(current))}
					charts={charts}
				/>
			)}
		</section>
	);
}

function Question({
	screen,
	quiz,
	benchmarkName,
}: {
	screen: QuestionScreen;
	quiz: ReturnType<typeof useQuizFlow>;
	benchmarkName: string;
}) {
	return (
		<QuizQuestion
			screen={screen}
			benchmarkName={benchmarkName}
			backLabel={backLabel(screen, quiz.current)}
			onAnswer={(patch) => quiz.setProgress(answered(screen, patch))}
			onEntry={(field, entry) =>
				quiz.setProgress(entered(screen, field, entry))
			}
			onBack={() => quiz.back(screen)}
			onNext={() => quiz.next(screen)}
		/>
	);
}

/**
 * The answers the section shows: those just finished until the URL's `fit`
 * changes to carry them, then the URL's. The router writes the URL after the
 * click, so without them the quiz would fall back to its first question.
 */
function useFinishedFit(fit: FitSearch | undefined) {
	const [finished, setFinished] = useState<FitSearch | null>(null);
	const [seen, setSeen] = useState(fit);
	if (fit !== seen) {
		setSeen(fit);
		setFinished(null);
	}
	return [finished ?? fit, setFinished] as const;
}

/** Back on a first question leads to the result, if there is one. */
function backLabel(screen: QuestionScreen, fit: FitSearch | undefined) {
	if (screen.index > 0) return "Back";
	return fit ? "Back to my plan" : null;
}

function Answer({
	benchmark,
	plans,
	fit,
	onChangeAnswers,
	charts,
}: {
	benchmark: BenchmarkId;
	plans: ReturnType<typeof planValues>;
	fit: FitSearch | undefined;
	onChangeAnswers: () => void;
	charts: ChartsAction;
}) {
	const inputs = useMemo(() => fitInputs(fit), [fit]);
	const { models: points } = leaderboards[benchmark];
	const result = useMemo(
		() =>
			Effect.runSync(
				recommendPlans({
					plans,
					points,
					workload: fitWorkload(inputs),
				}),
			),
		[points, plans, inputs],
	);
	return (
		<QuizResult
			result={result}
			inputs={inputs}
			benchmarkName={BENCHMARK_VIEWS[benchmark].tabLabel}
			points={points}
			onChangeAnswers={onChangeAnswers}
			charts={charts}
		/>
	);
}
