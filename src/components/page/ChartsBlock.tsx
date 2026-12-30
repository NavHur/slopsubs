import { memo } from "react";
import { ModelColorContext } from "#/components/chart/chartColors";
import { undrawnLines } from "#/lib/coverage";
import { familyName } from "#/lib/families";
import type { ChartFrame } from "../ChartSection";
import { ChartSentence, type SentenceWords } from "../ChartSentence";
import { ListOpener } from "../choose/ListOpener";
import type { List } from "../choose/useLists";
import { RankedSection } from "../RankedSection";
import { TasksSection } from "../TasksSection";
import { TradeoffSection } from "../TradeoffSection";
import { ValueSection } from "../ValueSection";
import { CHARTS_ID } from "./anchors";
import { ChartTabs } from "./ChartTabs";
import type { ChartsState } from "./useCharts";

/** What is picked, as a sentence puts it: a lone one by its own name. A count
 * stays in one line with what it counts. */
function pickedText(names: readonly string[], noun: string): string {
	if (names.length === 1) return names[0];
	return `${names.length || "no"}\u00a0${noun}s`;
}

/** The proof under the answer: one chart at a time, over the same plans and
 * models. */
export const ChartsBlock = memo(function ChartsBlock({
	charts,
	onChoose,
}: {
	charts: ChartsState;
	/** Opens a list of what the charts draw. */
	onChoose: (list: List) => void;
}) {
	const { chart, update } = charts;
	return (
		<section
			id={CHARTS_ID}
			aria-label="Charts"
			className="mt-14 min-h-svh pb-14 lg:mt-20 lg:pb-20"
		>
			<ChartTabs open={chart} onOpen={(next) => update({ chart: next })} />
			<div className="wrap pt-6 lg:pt-9">
				<ListOpeners onChoose={onChoose} />
				<OpenChart charts={charts} />
			</div>
		</section>
	);
});

function ListOpeners({ onChoose }: { onChoose: (list: List) => void }) {
	return (
		<div className="list-openers pb-4">
			<ListOpener onOpen={() => onChoose("plans")} className="toggle">
				Choose plans
			</ListOpener>
			<ListOpener onOpen={() => onChoose("models")} className="toggle">
				Choose models
			</ListOpener>
		</div>
	);
}

/** The compared plans and models that the open chart draws, in words. */
function drawnWords(charts: ChartsState): SentenceWords["drawn"] {
	const { view, drawn } = charts;
	if (drawn.families.size === 0) return null;
	const plans = charts.plans.filter(({ id }) => drawn.pricings.has(id));
	const families = charts.families.filter((id) => drawn.families.has(id));
	return {
		api: view.api,
		plans: pickedText(
			plans.map((plan) => plan.label),
			"plan",
		),
		models: pickedText(families.map(familyName), "model"),
		oneModel: families.length === 1,
	};
}

function OpenChart({ charts }: { charts: ChartsState }) {
	const { view, update, plot, plans, families, coverage, drawn } = charts;
	const frame = {
		pricings: [...plot.pricings.values()],
		view,
		onViewChange: update,
		sentence: <Sentence charts={charts} />,
		undrawn: plans.length > 0 ? undrawnLines(coverage, families, drawn) : [],
	} satisfies ChartFrame;
	return (
		<ModelColorContext value={plot.colorOf}>
			<NamedChart charts={charts} frame={frame} />
		</ModelColorContext>
	);
}

function NamedChart({
	charts: { chart, plot, camera, update },
	frame,
}: {
	charts: ChartsState;
	frame: ChartFrame;
}) {
	switch (chart) {
		case "cost-vs-score":
			return <ValueSection plot={plot.charts[chart]} frame={frame} />;
		case "tradeoffs":
			return (
				<TradeoffSection
					plot={plot.charts[chart]}
					frame={frame}
					camera={{
						linked: camera,
						write: (next) => update({ camera: next }),
					}}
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

/** What the open chart shows, and that its models aren't the week's when a link
 * named others. */
function Sentence({ charts }: { charts: ChartsState }) {
	return (
		<>
			<ChartSentence
				chart={charts.chart}
				words={{
					benchmark: charts.view.benchmark,
					onBenchmarkChange: charts.chooseBenchmark,
					drawn: drawnWords(charts),
				}}
			/>
			{charts.drawsOthers && (
				<p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-3 text-18md font-bold">
					The link you opened draws other models than your week&apos;s.
					<button
						type="button"
						onClick={({ currentTarget }) => {
							// The button goes, so the sentence's benchmark takes the focus.
							const section = currentTarget.closest(`#${CHARTS_ID}`);
							section?.querySelector("select")?.focus();
							charts.drawWeekModels();
						}}
						className="action min-h-6"
					>
						Draw your week&apos;s models
					</button>
				</p>
			)}
		</>
	);
}
