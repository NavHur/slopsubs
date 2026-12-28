import type { ReactNode } from "react";
import { BENCHMARK_IDS, type BenchmarkId } from "#/domain/enums";
import { BENCHMARK_GROUPS, BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { PinnableChart } from "#/lib/view";
import { InlineSelect } from "./InlineSelect";

/** What a chart draws, as its sentence puts it. */
type DrawnWords = {
	/** Whether it draws API prices beside the plans'. */
	api: boolean;
	/** The plans it draws, as the sentence puts them: "3 plans". */
	plans: string;
	/** The models it draws: "4 models". */
	models: string;
	/** Whether that is one model, which takes a verb of its own. */
	oneModel: boolean;
};

/** What a chart's sentence says, and the benchmark that it changes. */
export type SentenceWords = {
	benchmark: BenchmarkId;
	onBenchmarkChange: (id: BenchmarkId) => void;
	/** Null while the chart draws nothing. */
	drawn: DrawnWords | null;
};

/** What a chart shows, as one sentence with the benchmark in a box, which
 * changes it. */
export function ChartSentence({
	chart,
	words: { benchmark, onBenchmarkChange, drawn },
}: {
	chart: PinnableChart;
	words: SentenceWords;
}) {
	const task = (
		<BenchmarkWord benchmark={benchmark} onChange={onBenchmarkChange} />
	);
	return (
		<p className="w-fit max-w-[46ch] display text-32md leading-[1.12] text-balance @min-[44rem]/out:text-44md @min-[62rem]/out:text-52md @min-[62rem]/out:leading-[1.08]">
			{drawn ? drawnSentence(chart, task, drawn) : emptySentence(chart, task)}
		</p>
	);
}

/** What a chart is about, whatever is picked. */
function emptySentence(chart: PinnableChart, task: ReactNode): ReactNode {
	const sentences = {
		"cost-vs-score": (
			<>What one {task} task costs, against how a model scores.</>
		),
		tradeoffs: (
			<>What one {task} task costs, how long it takes and how it scores.</>
		),
		"tasks-per-week": <>A week on a plan, counted in {task} tasks.</>,
		"ranked-cost": <>What one {task} task costs, cheapest first.</>,
	} satisfies Record<PinnableChart, ReactNode>;
	return sentences[chart];
}

function drawnSentence(
	chart: PinnableChart,
	task: ReactNode,
	{ api, plans, models, oneModel }: DrawnWords,
): ReactNode {
	const prices = api ? `${plans} and at API prices` : plans;
	const sentences = {
		"cost-vs-score": (
			<>
				What one {task} task costs on {prices}, against how {models}{" "}
				{oneModel ? "scores" : "score"}.
			</>
		),
		tradeoffs: (
			<>
				What one {task} task costs on {prices}, how long it takes and how it
				scores, with {models}.
			</>
		),
		"tasks-per-week": (
			<>
				A week on {plans} with {models}, counted in {task} tasks.
			</>
		),
		"ranked-cost": (
			<>
				What one {task} task costs on {prices} with {models}, cheapest first.
			</>
		),
	} satisfies Record<PinnableChart, ReactNode>;
	return sentences[chart];
}

/** The benchmark every chart plots, whose tasks they price. */
function BenchmarkWord({
	benchmark,
	onChange,
}: {
	benchmark: BenchmarkId;
	onChange: (id: BenchmarkId) => void;
}) {
	return (
		<InlineSelect
			label="Benchmark that defines a task"
			text={BENCHMARK_VIEWS[benchmark].tabLabel}
			value={benchmark}
			onChange={(value) => {
				const id = BENCHMARK_IDS.find((known) => known === value);
				if (id) onChange(id);
			}}
		>
			{BENCHMARK_GROUPS.map(({ source, ids }) => (
				<optgroup key={source} label={source}>
					{ids.map((id) => (
						<option key={id} value={id}>
							{BENCHMARK_VIEWS[id].tabLabel}
						</option>
					))}
				</optgroup>
			))}
		</InlineSelect>
	);
}
