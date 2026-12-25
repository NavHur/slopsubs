import type { BenchmarkPoint } from "#/domain/model";
import type { Recommendation } from "#/domain/recommend";
import type { FitInputs } from "#/lib/fit";
import {
	type ChartPick,
	type ChartSelection,
	chartPick,
	isPickShown,
} from "#/lib/fitCharts";
import { answersSummary, showInChartsLabel } from "#/lib/fitCopy";
import { FitResults } from "./FitResults";

/**
 * Where the referral points: LiteQuiz, the one-question-at-a-time form
 * builder this quiz takes after.
 */
// ceiling: LiteQuiz's dev deployment, its only public host for now; switch to
// litequiz.com once LiteQuiz's production deployment is live there.
const LITEQUIZ_URL =
	"https://quiz-dev.pnav.dev/?utm_source=slopsubs&utm_medium=referral&utm_campaign=plan-fit";

/**
 * The quiz's answer: what was asked, the plans, a way to ask again, and,
 * when plans fit, a way to put them in the charts below.
 */
export function QuizResult({
	result,
	inputs,
	benchmarkName,
	points,
	onChangeAnswers,
	charts,
}: {
	result: Recommendation;
	inputs: FitInputs;
	benchmarkName: string;
	/** The benchmark's points the result was priced from. */
	points: readonly BenchmarkPoint[];
	onChangeAnswers: () => void;
	charts: ChartsAction;
}) {
	const pick = chartPick(result, inputs);
	return (
		<div className="flex flex-col">
			<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-13md">
				<p className="text-pretty text-muted">
					{answersSummary(inputs, benchmarkName, points)}
				</p>
				<button
					type="button"
					onClick={onChangeAnswers}
					className="text-fg underline decoration-dotted underline-offset-2 hover:text-accent max-lg:min-h-11"
				>
					Change answers
				</button>
				{pick && (
					<ShowInCharts
						pick={pick}
						shown={isPickShown(pick, charts.shown)}
						onShow={charts.onShow}
					/>
				)}
			</div>
			<FitResults
				result={result}
				inputs={inputs}
				benchmarkName={benchmarkName}
			/>
			<Referral />
		</div>
	);
}

function Referral() {
	return (
		<p className="mt-6 text-12md text-subtle max-lg:mt-3">
			Like this quiz?{" "}
			<a
				href={LITEQUIZ_URL}
				target="_blank"
				rel="noreferrer"
				className="text-muted underline decoration-dotted underline-offset-2 hover:text-fg max-lg:inline-flex max-lg:min-h-11 max-lg:items-center"
			>
				Build your own with LiteQuiz
			</a>
		</p>
	);
}

/** The charts below the result: what they show, and a way to show the pick. */
export type ChartsAction = {
	shown: ChartSelection;
	onShow: (pick: ChartPick) => void;
};

/** Puts the plans that fit in the charts; once they are there, says so. */
function ShowInCharts({
	pick,
	shown,
	onShow,
}: {
	pick: ChartPick;
	shown: boolean;
	onShow: (pick: ChartPick) => void;
}) {
	return (
		<button
			type="button"
			disabled={shown}
			onClick={() => onShow(pick)}
			className="min-h-8 rounded-sm border border-fg/60 px-3 text-13md font-medium text-fg transition-colors hover:border-fg hover:bg-fg/5 disabled:border-line disabled:font-normal disabled:text-muted disabled:hover:bg-transparent max-lg:min-h-11 sm:ml-auto"
		>
			{showInChartsLabel(pick, shown)}
		</button>
	);
}
