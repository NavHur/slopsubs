// The shared links check-shared-links opens, and what each must show.

import chart from "../src/data/chart-benchmarks.json" with { type: "json" };
import plans from "../src/data/plans.json" with { type: "json" };

/** A model as the page names it; see familyName. */
function modelName(family: string): string {
	const records = Object.values(chart.leaderboards).flatMap((b) => b.models);
	const record = records.find((each) => each.family === family);
	return (record?.name ?? family).replace(/^Claude /, "");
}

const PIN = "cost-vs-score.claude-max-20x.claude-fable-5-2-high";
const WEEK = '{"models":["claude-fable-5-2"],"unit":"tasks","amount":40}';

/** Long plan and model names beside a cost range, too wide for one line. */
const LONG_NAMES_SEARCH =
	'?plans=["google-ai-pro-deal-4-99","ollama-max"]&benchmark=terminalbench-4-1&chart=ranked-cost';

/** Whether the pages ask to count promotions: only while some plan has one. */
const ASKS_ABOUT_PROMOS = plans.some((plan) =>
	Object.values(plan.promotionByFamily).some((promo) => promo.usageFactor),
);

/** Phone views whose ranked-cost rows wrap, so a wider reading could move them. */
export const WRAPPED_ROWS = [
	{ width: 390, search: LONG_NAMES_SEARCH },
	{ width: 360, search: "?benchmark=omniscience&chart=ranked-cost" },
];

/** A link, the benchmark its charts must end on, what it must show, and whether
 * it opens on its chart rather than on the week above the charts. */
export type SharedLink = {
	/** The front page without one. */
	page?: string;
	search: string;
	benchmark?: string;
	shows: string;
	onChart?: boolean;
	/** Whether the page picks the plans, by "Pick for me" in their list. */
	picksPlans?: boolean;
	/** A model that must be picked in the list of models. */
	pickedModel?: string;
	/** Controls by their text, and whether each must be on. */
	controls?: Record<string, boolean>;
};

export function pathOf({ page = "", search }: SharedLink): string {
	return page + search;
}

export const LINKS: SharedLink[] = [
	{
		search: "",
		benchmark: "Intelligence Index",
		shows: "#cost-vs-score",
		picksPlans: true,
	},
	{
		// The front page as its address reads once it is open.
		search:
			"?benchmark=intelligence&scale=log&pareto=false&api=true&promos=true&labels=true&plans=auto&families=auto",
		benchmark: "Intelligence Index",
		shows: "#cost-vs-score",
		picksPlans: true,
	},
	{
		search:
			'?plans=["claude-max-5x","copilot-max"]&families=auto&fit={"among":["claude-opus-5-6"],"amount":900}',
		benchmark: "Intelligence Index",
		shows: 'input[aria-label="Dollars a week"][value="900"]',
		picksPlans: false,
		pickedModel: modelName("claude-opus-5-6"),
	},
	{
		// Named when a week and the charts could differ: both stay as they were.
		search: `?plans=["chatgpt-pro-100"]&families=["gpt-6-3-astra"]&fit=${WEEK}`,
		benchmark: "Intelligence Index",
		shows: `#cost-vs-score [role="button"][aria-label*="${modelName("gpt-6-3-astra")}"]`,
		picksPlans: false,
		pickedModel: modelName("claude-fable-5-2"),
	},
	{
		search: "?benchmark=omniscience",
		benchmark: "Omniscience",
		shows: "#cost-vs-score",
	},
	{
		// Without a week, it is about the plans that the charts drew.
		search: "?promos=false",
		benchmark: "Intelligence Index",
		shows: "#cost-vs-score",
		picksPlans: false,
	},
	{
		search: "?scale=linear&pareto=true",
		benchmark: "Intelligence Index",
		shows: "#cost-vs-score",
		controls: { Linear: true, "Pareto line": true },
	},
	{
		search: "?api=false&labels=false",
		benchmark: "Intelligence Index",
		// With no names beside the points, the models are listed under them.
		shows: "#cost-vs-score [data-model-legend]",
		controls: { "API prices": false },
	},
	{
		search: "?chart=ranked-cost",
		benchmark: "Intelligence Index",
		shows: "#ranked-cost",
		onChart: true,
	},
	{
		search: "?benchmark=omniscience&chart=tradeoffs",
		benchmark: "Omniscience",
		shows: "#tradeoffs",
		onChart: true,
	},
	{
		search: "?chart=tradeoffs",
		benchmark: "Intelligence Index",
		shows: "#tradeoffs",
		onChart: true,
	},
	{
		search: "?chart=tradeoffs&camera=0,0",
		benchmark: "Intelligence Index",
		shows: "#tradeoffs",
		onChart: true,
		controls: { "Time × score": true, "3D": false },
	},
	{
		// The link's week, above the charts, is not as tall as the example.
		search: `?fit=${WEEK}&chart=tradeoffs`,
		benchmark: "Intelligence Index",
		shows: "#tradeoffs",
		onChart: true,
	},
	{
		search: '?plans=["claude-pro"]&families=["gpt-5-5"]&chart=tasks-per-week',
		benchmark: "Intelligence Index",
		shows: "#tasks-per-week",
		onChart: true,
	},
	{
		search: LONG_NAMES_SEARCH,
		benchmark: "Terminal-Bench 4.1",
		// Without this plan the link no longer draws a name long enough to wrap.
		shows:
			'#ranked-cost [role="group"][aria-label*="Google AI Pro ($4.99 deal)"]',
		onChart: true,
	},
	{
		search: "?benchmark=retired&scale=nope",
		benchmark: "Intelligence Index",
		shows: "#cost-vs-score",
	},
	{
		search: `?fit=${WEEK}`,
		benchmark: "Intelligence Index",
		shows: 'input[aria-label="Tasks a week"][value="40"]',
	},
	{
		search: '?fit={"amount":"lots"}&chart=plan-fit',
		benchmark: "Intelligence Index",
		shows: 'input[aria-label="Dollars a week"][value="250"]',
	},
	{
		page: "plans",
		search: `?fit=${WEEK}`,
		shows: 'input[aria-label="Tasks a week"][value="40"]',
	},
	{
		// The front page's chart stays in the link, for the way back.
		page: "plans",
		search: "?chart=tradeoffs&promos=false",
		shows: "table tbody th",
		controls: ASKS_ABOUT_PROMOS ? { "Count usage promotions": false } : {},
	},
	{
		search: `?pin=${PIN}&chart=cost-vs-score`,
		benchmark: "Intelligence Index",
		shows: '#cost-vs-score [aria-label="Close details"]',
		onChart: true,
	},
	{
		search: `?pin=${PIN}&vs=chatgpt-pro-200.gpt-6-2-sol-xhigh&chart=cost-vs-score`,
		benchmark: "Intelligence Index",
		// A comparison's table has a column per point beside the labels.
		shows: "#cost-vs-score table thead th:nth-child(3)",
		onChart: true,
	},
	{
		// A pin alone opens its own chart.
		search: "?pin=ranked-cost.api.claude-fable-5-2-high",
		benchmark: "Intelligence Index",
		shows: '#ranked-cost [role="button"][aria-pressed="true"]',
		onChart: true,
	},
	{
		search: "?pin=ranked-cost.api.claude-fable-5-2-high&chart=ranked-cost",
		benchmark: "Intelligence Index",
		shows: '#ranked-cost [role="button"][aria-pressed="true"]',
		onChart: true,
	},
];
