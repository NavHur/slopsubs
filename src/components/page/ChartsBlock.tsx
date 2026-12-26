import { cn } from "cn";
import { ModelColorContext } from "#/components/chart/chartColors";
import { undrawnLines } from "#/lib/coverage";
import { familyName } from "#/lib/families";
import type { ChartFrame } from "../ChartSection";
import { ChartSentence, type SentenceWords } from "../ChartSentence";
import { RankedSection } from "../RankedSection";
import { TasksSection } from "../TasksSection";
import { TradeoffSection } from "../TradeoffSection";
import { ValueSection } from "../ValueSection";
import { CHARTS_ID } from "./anchors";
import { ChartTabs } from "./ChartTabs";
import { Picker } from "./Picker";
import type { ValuePageState } from "./useValuePage";

/** What is picked, as a sentence puts it: a lone one by its own name. */
function pickedText(names: readonly string[], noun: string): string {
	if (names.length === 1) return names[0];
	return `${names.length || "no"} ${noun}s`;
}

/** The proof under the answer: one chart at a time, and what it draws. */
export function ChartsBlock({ page }: { page: ValuePageState }) {
	const { chart, update } = page;
	return (
		<section
			id={CHARTS_ID}
			aria-label="Charts"
			className="paper mt-12 min-h-svh pt-8 pb-14 sm:mt-16 sm:pt-10"
		>
			<div className="wrap">
				<ChartTabs open={chart} onOpen={(next) => update({ chart: next })} />
				<ChartAndLists page={page} />
			</div>
		</section>
	);
}

/** The open chart, with an open list beside it where there is room. */
function ChartAndLists({ page }: { page: ValuePageState }) {
	const list = page.picker.open;
	return (
		<ModelColorContext value={page.plot.colorOf}>
			<div
				className={cn(
					"mt-3",
					list && "lg:grid lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-x-8",
				)}
			>
				<OpenChart page={page} />
				{list && <Picker page={page} tab={list} />}
			</div>
		</ModelColorContext>
	);
}

function sentenceWords(page: ValuePageState) {
	const { view, week, checkedPlans, picker } = page;
	const { shownFamilies } = page.plot;
	return {
		benchmark: view.benchmark,
		onBenchmarkChange: (benchmark) => week.current?.chooseBenchmark(benchmark),
		api: view.api,
		lists: {
			plans: {
				text: pickedText(
					checkedPlans.map((plan) => plan.label),
					"plan",
				),
				open: picker.open === "plans",
			},
			models: {
				text: pickedText(shownFamilies.map(familyName), "model"),
				open: picker.open === "models",
			},
		},
		oneModel: shownFamilies.length === 1,
		onList: picker.toggle,
	} satisfies SentenceWords;
}

/** The models with a time to draw, on the chart that weighs it. When none has
 * one, the chart says so itself. */
function timedFamilies({ chart, plot }: ValuePageState) {
	const { tradeoffs } = plot.charts;
	if (chart !== "tradeoffs" || tradeoffs.kind === "empty") return null;
	return new Set(tradeoffs.drawn.map(({ modelId }) => modelId));
}

function OpenChart({ page }: { page: ValuePageState }) {
	const { chart, view, update, plot, checkedPlans, coverage } = page;
	const camera = {
		linked: page.camera,
		write: (next: string | undefined) => update({ camera: next }),
	};
	const frame = {
		pricings: [...plot.pricings.values()],
		view,
		onViewChange: update,
		sentence: <ChartSentence chart={chart} words={sentenceWords(page)} />,
		undrawn:
			checkedPlans.length > 0
				? undrawnLines(coverage, plot.shownFamilies, timedFamilies(page))
				: [],
	} satisfies ChartFrame;
	switch (chart) {
		case "cost-vs-score":
			return <ValueSection plot={plot.charts[chart]} frame={frame} />;
		case "tradeoffs":
			return (
				<TradeoffSection
					plot={plot.charts[chart]}
					frame={frame}
					camera={camera}
				/>
			);
		case "tasks-per-week":
			return <TasksSection plot={plot.charts[chart]} frame={frame} />;
		case "ranked-cost":
			return <RankedSection plot={plot.charts[chart]} frame={frame} />;
		default:
			return chart satisfies never;
	}
}
