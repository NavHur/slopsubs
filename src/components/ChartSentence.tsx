import type { ReactNode } from "react";
import { BENCHMARK_IDS, type BenchmarkId } from "#/domain/enums";
import { BENCHMARK_GROUPS, BENCHMARK_VIEWS } from "#/lib/benchmarks";
import type { PinnableChart } from "#/lib/view";
import { InlineSelect } from "./InlineSelect";
import type { PickerTab } from "./picker/PickerTabs";

/** A list the sentence's words open, and how much of it is picked. */
export type PickedList = {
	/** What is picked, as the sentence puts it: "3 plans". */
	text: string;
	open: boolean;
};

/** What the words of a chart's sentence say and change. */
export type SentenceWords = {
	benchmark: BenchmarkId;
	onBenchmarkChange: (id: BenchmarkId) => void;
	/** Whether the charts draw API prices beside the plans'. */
	api: boolean;
	lists: Record<PickerTab, PickedList>;
	/** Whether one model is picked, which takes a verb of its own. */
	oneModel: boolean;
	/** Opens or closes a list; `opener` is the word that was pressed. */
	onList: (list: PickerTab, opener: HTMLButtonElement) => void;
};

/** What a chart shows, as one sentence whose underlined words change it. */
export function ChartSentence({
	chart,
	words,
}: {
	chart: PinnableChart;
	words: SentenceWords;
}) {
	const { benchmark, onBenchmarkChange, oneModel } = words;
	const task = (
		<BenchmarkWord benchmark={benchmark} onChange={onBenchmarkChange} />
	);
	const sentences = {
		"cost-vs-score": (
			<>
				What one {task} task costs on <Prices words={words} end="," /> against
				how <ListWord list="models" words={words} />{" "}
				{oneModel ? "scores" : "score"}.
			</>
		),
		tradeoffs: (
			<>
				What one {task} task costs on <Prices words={words} end="," /> how long
				it takes and how it scores, with{" "}
				<ListWord list="models" words={words} end="." />
			</>
		),
		"tasks-per-week": (
			<>
				A week on <ListWord list="plans" words={words} /> with{" "}
				<ListWord list="models" words={words} end="," /> counted in {task}{" "}
				tasks.
			</>
		),
		"ranked-cost": (
			<>
				What one {task} task costs on <Prices words={words} /> with{" "}
				<ListWord list="models" words={words} end="," /> cheapest first.
			</>
		),
	} satisfies Record<PinnableChart, ReactNode>;
	return (
		<p className="w-fit max-w-[46ch] display text-32md leading-[1.12] text-balance lg:text-52md lg:leading-[1.08]">
			{sentences[chart]}
		</p>
	);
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

type WordProps = {
	words: SentenceWords;
	/** The sentence's mark after it, which can't start a line on its own. */
	end?: string;
};

/** The plans, and API prices while the charts draw them. */
function Prices({ words, end = "" }: WordProps) {
	if (!words.api) return <ListWord list="plans" words={words} end={end} />;
	return (
		<>
			<ListWord list="plans" words={words} /> and at API prices{end}
		</>
	);
}

/** Opens the list it counts, beside the chart or over it on a phone. */
function ListWord({
	list,
	words: { lists, onList },
	end = "",
}: WordProps & { list: PickerTab }) {
	const { text, open } = lists[list];
	return (
		<span className="inline-block">
			<button
				type="button"
				aria-expanded={open}
				onClick={(event) => onList(list, event.currentTarget)}
				className="handle cursor-pointer text-left"
			>
				{text}
			</button>
			{end}
		</span>
	);
}
