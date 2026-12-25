// The shared links check-shared-links opens, and what each must show.

const PIN = "cost-vs-score.claude-max-20x.claude-fable-5-2-high";
const QUIZ_RESULT =
	'{"models":["claude-fable-5-2"],"unit":"tasks","amount":40}';

/** Long plan and model names beside a cost range, too wide for one line. */
export const LONG_NAMES_SEARCH =
	'?plans=["google-ai-pro-deal-4-99","ollama-max"]&benchmark=terminalbench-4-1&chart=ranked-cost';

/**
 * Each link, the benchmark it must end on, what it must show, and
 * the section whose top must end up against the bottom of the sticky nav.
 */
export const LINKS: {
	search: string;
	benchmark: string;
	shows?: string;
	lands?: string;
}[] = [
	{ search: "", benchmark: "Intelligence Index" },
	{ search: "?benchmark=omniscience", benchmark: "Omniscience" },
	{ search: "?scale=linear&pareto=true", benchmark: "Intelligence Index" },
	{ search: "?api=false&labels=false", benchmark: "Intelligence Index" },
	{ search: "?chart=ranked-cost", benchmark: "Intelligence Index" },
	{
		search: "?benchmark=omniscience&chart=tradeoffs",
		benchmark: "Omniscience",
		lands: "tradeoffs",
	},
	{
		search: "?chart=tradeoffs",
		benchmark: "Intelligence Index",
		lands: "tradeoffs",
	},
	{
		// The quiz result renders after hydration and is taller than the quiz.
		search: `?fit=${QUIZ_RESULT}&chart=tradeoffs`,
		shows: '#plan-fit [aria-live="polite"]',
		benchmark: "Intelligence Index",
		lands: "tradeoffs",
	},
	{
		search: '?plans=["claude-pro"]&families=["gpt-5-5"]&chart=tasks-per-week',
		benchmark: "Intelligence Index",
	},
	{
		search: LONG_NAMES_SEARCH,
		benchmark: "Terminal-Bench 4.1",
		// Without this plan the link no longer draws a name long enough to wrap.
		shows:
			'#ranked-cost [role="group"][aria-label*="Google AI Pro ($4.99 deal)"]',
	},
	{ search: "?benchmark=retired&scale=nope", benchmark: "Intelligence Index" },
	{ search: `?fit=${QUIZ_RESULT}`, benchmark: "Intelligence Index" },
	{
		search: '?fit={"amount":"lots"}&chart=plan-fit',
		benchmark: "Intelligence Index",
	},
	{
		search: `?pin=${PIN}&chart=cost-vs-score`,
		benchmark: "Intelligence Index",
		shows: '#cost-vs-score [aria-label="Close details"]',
	},
	{
		search: `?pin=${PIN}&vs=chatgpt-pro-200.gpt-6-2-sol-xhigh&chart=cost-vs-score`,
		benchmark: "Intelligence Index",
		// A comparison's table has a column per point beside the labels.
		shows: "#cost-vs-score table thead th:nth-child(3)",
	},
	{
		search: "?pin=ranked-cost.api.claude-fable-5-2-high&chart=ranked-cost",
		benchmark: "Intelligence Index",
		shows: '#ranked-cost [role="button"][aria-pressed="true"]',
	},
];
