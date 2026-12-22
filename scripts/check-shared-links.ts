// Opens shared links against the prerendered build; fails on a hydration error,
// a view left hidden, or one shown before slow scripts run. See README.md.

import { Effect, Schema } from "effect";
import { type Browser, type Page } from "playwright-core";
import {
	browserOperation,
	browserRead,
	openBrowserPage,
	BrowserCheckError,
	launchBrowser,
	routeRequests,
	siteOrigin,
} from "./effects/browser.ts";

const PIN = "cost-vs-score.claude-max-20x.claude-fable-5-2-high";
const QUIZ_RESULT =
	'{"models":["claude-fable-5-2"],"unit":"tasks","amount":40}';

/**
 * Each link, the benchmark it must end on, what it must show, and
 * the section whose top must end up against the bottom of the sticky nav.
 */
const LINKS: {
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

const VIEWPORTS = [
	{ width: 1440, height: 900 },
	{ width: 390, height: 844 },
	{ width: 1280, height: 800 },
	{ width: 752, height: 900 },
];

/** Long enough for the view to show and a linked section's jump to settle. */
const SETTLE_MS = 1500;

/** How far below the nav's bottom a landed section's top may sit: rounding. */
const LANDING_SLACK_PX = 1;
/** How far a landed section's top may tuck under the nav: rounding. */
const ROUNDING_PX = 1;

/** Collects the layout shift a page records, as Cumulative Layout Shift does. */
function recordLayoutShift() {
	const page = window as unknown as { layoutShift: number };
	page.layoutShift = 0;
	new PerformanceObserver((list) => {
		for (const entry of list.getEntries() as unknown as {
			value: number;
			hadRecentInput: boolean;
		}[]) {
			if (!entry.hadRecentInput) page.layoutShift += entry.value;
		}
	}).observe({ type: "layout-shift", buffered: true });
}

const LinkState = Schema.Struct({
	pending: Schema.Boolean,
	picked: Schema.UndefinedOr(Schema.NullOr(Schema.String)),
	shown: Schema.Boolean,
	layoutShift: Schema.Finite,
});

/** The top of section `id` less the bottom of the sticky nav; null if either is missing. */
function landingGap(id: string): number | null {
	const section = document.getElementById(id);
	const nav = document
		.querySelector('nav[aria-label="Charts"]')
		?.closest(".sticky");
	if (!section || !nav) return null;
	return (
		section.getBoundingClientRect().top - nav.getBoundingClientRect().bottom
	);
}

/** What is wrong with where section `id` landed; nothing when no section is due. */
const landingProblems = Effect.fnUntraced(function* (
	page: Page,
	id: string | undefined,
) {
	if (id === undefined) return [];
	if (new URL(page.url()).searchParams.get("chart") !== id)
		return [`URL lost chart=${id}`];
	const gap = yield* browserRead(
		Schema.NullOr(Schema.Finite),
		"Read landing gap",
		() => page.evaluate(landingGap, id),
	);
	if (gap === null) return [`#${id} or the sticky nav is missing`];
	if (gap < -ROUNDING_PX)
		return [`#${id} lands ${Math.round(-gap)} px under the nav`];
	if (gap > LANDING_SLACK_PX)
		return [`#${id} lands ${Math.round(gap)} px below the nav`];
	return [];
});

/** Opens one link; returns what went wrong on it, if anything. */
const checkLink = Effect.fnUntraced(function* (
	browser: Browser,
	url: string,
	viewport: (typeof VIEWPORTS)[number],
	{ benchmark, shows, lands }: Omit<(typeof LINKS)[number], "search">,
) {
	const page = yield* openBrowserPage(browser, { viewport });
	const problems: string[] = [];
	page.on("console", (message) => {
		if (message.type() === "error") problems.push(message.text());
	});
	page.on("pageerror", (error) => problems.push(String(error)));
	yield* browserOperation("addInitScript", () =>
		page.addInitScript(recordLayoutShift),
	);
	yield* browserOperation("goto", () =>
		page.goto(url, { waitUntil: "networkidle" }),
	);
	yield* browserOperation("waitForTimeout", () =>
		page.waitForTimeout(SETTLE_MS),
	);
	const state = yield* browserRead(LinkState, "Read link state", () =>
		page.evaluate(
			(shows) => ({
				pending: "viewPending" in document.documentElement.dataset,
				shown: shows === undefined || document.querySelector(shows) !== null,
				picked: document.querySelector<HTMLSelectElement>(
					'select[aria-label="Benchmark that defines a task"]',
				)?.selectedOptions[0]?.textContent,
				layoutShift: (window as unknown as { layoutShift: number }).layoutShift,
			}),
			shows,
		),
	);

	problems.push(...(yield* landingProblems(page, lands)));
	if (state.pending) problems.push("the view is still hidden");
	if (!state.shown) problems.push(`the page does not show ${shows}`);
	if (state.picked !== benchmark)
		problems.push(`benchmark is ${state.picked}, not ${benchmark}`);
	return { problems, layoutShift: state.layoutShift };
}, Effect.scoped);

/** Longer than the 2 s the CSS fallback once waited, shorter than its 10 s. */
const SLOW_BUNDLE_MS = 3000;

const readVisibility = Effect.fnUntraced(function* (page: Page, url: string) {
	yield* browserOperation("goto", () =>
		page.goto(url, { waitUntil: "commit" }),
	);
	yield* browserOperation("waitForTimeout", () =>
		page.waitForTimeout(SLOW_BUNDLE_MS - 500),
	);
	return yield* browserRead(Schema.String, "Read view visibility", () =>
		page.evaluate(
			() =>
				getComputedStyle(document.querySelector("[data-view-dependent]")!)
					.visibility,
		),
	);
});

/** Holds the app's scripts back; whether the view stayed hidden meanwhile. */
const staysHiddenWhileSlow = Effect.fnUntraced(function* (
	browser: Browser,
	url: string,
) {
	const page = yield* openBrowserPage(browser, { viewport: VIEWPORTS[1] });
	const routeFailed = yield* routeRequests(page, "**/*.js", (route) =>
		Effect.sleep(SLOW_BUNDLE_MS).pipe(
			Effect.andThen(
				browserOperation("Continue request", () => route.continue()),
			),
		),
	);
	const visibility = yield* Effect.raceFirst(
		readVisibility(page, url),
		routeFailed,
	);

	return visibility === "hidden";
}, Effect.scoped);

function reportLink(
	width: number,
	search: string,
	result: { problems: string[]; layoutShift: number },
) {
	const ok = result.problems.length === 0;
	const shift = result.layoutShift.toFixed(4);
	console.log(
		`${ok ? "ok  " : "FAIL"} ${width}px ${search || "/"} (layout shift ${shift})`,
	);
	for (const problem of result.problems) console.log(`     ${problem}`);
	return ok;
}

const checkViewport = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	viewport: (typeof VIEWPORTS)[number],
) {
	let failures = 0;
	for (const { search, ...expected } of LINKS) {
		const result = yield* checkLink(
			browser,
			new URL(search, origin).href,
			viewport,
			expected,
		);
		if (!reportLink(viewport.width, search, result)) failures++;
	}
	return failures;
});

const main = Effect.gen(function* () {
	const origin = yield* siteOrigin();
	const browser = yield* launchBrowser();
	const failed = yield* Effect.forEach(
		VIEWPORTS,
		(viewport) => checkViewport(browser, origin, viewport),
		{ concurrency: 2 },
	);
	let failures = failed.reduce((total, count) => total + count, 0);
	const slowUrl = new URL("?benchmark=omniscience", origin).href;
	const hidden = yield* staysHiddenWhileSlow(browser, slowUrl);
	if (!hidden) failures++;
	console.log(
		`${hidden ? "ok  " : "FAIL"} slow scripts: the view ${hidden ? "stays hidden" : "showed the default early"}`,
	);

	if (failures > 0)
		return yield* new BrowserCheckError({
			message: `${failures} shared link checks failed`,
		});
});

await Effect.runPromise(Effect.scoped(main));
