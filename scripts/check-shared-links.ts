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

/** Each link, the benchmark tab it must end on, and what its pin must show. */
const LINKS: { search: string; benchmark: string; shows?: string }[] = [
	{ search: "", benchmark: "Intelligence Index" },
	{ search: "?benchmark=omniscience", benchmark: "Omniscience" },
	{ search: "?scale=linear&pareto=true", benchmark: "Intelligence Index" },
	{ search: "?api=false&labels=false", benchmark: "Intelligence Index" },
	{ search: "?chart=ranked-cost", benchmark: "Intelligence Index" },
	{
		search: '?plans=["claude-pro"]&families=["gpt-5-5"]&chart=tasks-per-week',
		benchmark: "Intelligence Index",
	},
	{ search: "?benchmark=retired&scale=nope", benchmark: "Intelligence Index" },
	{
		search: '?fit={"models":["claude-fable-5-2"],"unit":"tasks","amount":40}',
		benchmark: "Intelligence Index",
	},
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
];

/** Long enough for the view to show and a linked section's jump to settle. */
const SETTLE_MS = 1500;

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
	pressed: Schema.UndefinedOr(Schema.NullOr(Schema.String)),
	shown: Schema.Boolean,
	layoutShift: Schema.Finite,
});

/** Opens one link; returns what went wrong on it, if anything. */
const checkLink = Effect.fnUntraced(function* (
	browser: Browser,
	url: string,
	viewport: (typeof VIEWPORTS)[number],
	{ benchmark, shows }: Omit<(typeof LINKS)[number], "search">,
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
				pressed: document
					.querySelector('[aria-label="Benchmark that defines a task"]')
					?.querySelector("[aria-pressed=true]")?.textContent,
				layoutShift: (window as unknown as { layoutShift: number }).layoutShift,
			}),
			shows,
		),
	);

	if (state.pending) problems.push("the view is still hidden");
	if (!state.shown) problems.push(`the pin does not show ${shows}`);
	if (state.pressed !== benchmark)
		problems.push(`benchmark is ${state.pressed}, not ${benchmark}`);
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
	let failures = 0;
	for (const viewport of VIEWPORTS)
		failures += yield* checkViewport(browser, origin, viewport);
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
