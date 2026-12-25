// Opens shared links against the prerendered build; fails on a hydration error,
// a view left hidden, or one shown before slow scripts run. See README.md.

import { Console, Effect, Schema } from "effect";
import type { Browser, Page } from "playwright-core";
import {
	browserOperation,
	browserRead,
	openBrowserPage,
	BrowserCheckError,
	launchBrowser,
	routeRequests,
	siteOrigin,
} from "./effects/browser.ts";
import { LINKS } from "./shared-links.ts";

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
	window.layoutShift = 0;
	new PerformanceObserver((list) => {
		for (const entry of list.getEntries()) {
			if (!entry.hadRecentInput)
				window.layoutShift = (window.layoutShift ?? 0) + (entry.value ?? 0);
		}
	}).observe({ type: "layout-shift", buffered: true });
}

const LinkState = Schema.Struct({
	pending: Schema.Boolean,
	picked: Schema.UndefinedOr(Schema.NullOr(Schema.String)),
	shown: Schema.Boolean,
	/** How far the page scrolls sideways (px). */
	sidewaysPx: Schema.Finite,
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
	return gapProblems(id, gap);
});

function gapProblems(id: string, gap: number | null): string[] {
	if (gap === null) return [`#${id} or the sticky nav is missing`];
	if (gap < -ROUNDING_PX)
		return [`#${id} lands ${Math.round(-gap)} px under the nav`];
	if (gap > LANDING_SLACK_PX)
		return [`#${id} lands ${Math.round(gap)} px below the nav`];
	return [];
}

function readLinkState(page: Page, shows: string | undefined) {
	return browserRead(LinkState, "Read link state", () =>
		page.evaluate(
			(selector) => ({
				pending: "viewPending" in document.documentElement.dataset,
				shown:
					selector === undefined || document.querySelector(selector) !== null,
				picked: document.querySelector<HTMLSelectElement>(
					'select[aria-label="Benchmark that defines a task"]',
				)?.selectedOptions[0]?.textContent,
				sidewaysPx:
					document.documentElement.scrollWidth -
					document.documentElement.clientWidth,
				layoutShift: window.layoutShift,
			}),
			shows,
		),
	);
}

/** Console and page errors the page reports from now on. */
function recordProblems(page: Page) {
	const problems: string[] = [];
	page.on("console", (message) => {
		if (message.type() === "error") problems.push(message.text());
	});
	page.on("pageerror", (error) => problems.push(String(error)));
	return problems;
}

const openLink = Effect.fnUntraced(function* (page: Page, url: string) {
	yield* browserOperation("addInitScript", () =>
		page.addInitScript(recordLayoutShift),
	);
	yield* browserOperation("goto", () =>
		page.goto(url, { waitUntil: "networkidle" }),
	);
	yield* browserOperation("waitForTimeout", () =>
		page.waitForTimeout(SETTLE_MS),
	);
});

function stateProblems(
	state: typeof LinkState.Type,
	{ benchmark, shows }: { benchmark: string; shows?: string },
) {
	const problems: string[] = [];
	if (state.pending) problems.push("the view is still hidden");
	if (!state.shown) problems.push(`the page does not show ${shows}`);
	if (state.sidewaysPx > 0)
		problems.push(`the page scrolls ${state.sidewaysPx} px sideways`);
	if (state.picked !== benchmark)
		problems.push(`benchmark is ${state.picked}, not ${benchmark}`);
	return problems;
}

/** Opens one link; returns what went wrong on it, if anything. */
const checkLink = Effect.fnUntraced(function* (
	browser: Browser,
	url: string,
	viewport: (typeof VIEWPORTS)[number],
	expected: Omit<(typeof LINKS)[number], "search">,
) {
	const page = yield* openBrowserPage(browser, { viewport });
	const problems = recordProblems(page);
	yield* openLink(page, url);
	const state = yield* readLinkState(page, expected.shows);
	problems.push(...(yield* landingProblems(page, expected.lands)));
	problems.push(...stateProblems(state, expected));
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
		page.evaluate(() => {
			const view = document.querySelector("[data-view-dependent]");
			if (!view) throw new Error("No view-dependent element");
			return getComputedStyle(view).visibility;
		}),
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

const reportLink = Effect.fnUntraced(function* (
	width: number,
	search: string,
	result: { problems: string[]; layoutShift: number },
) {
	const ok = result.problems.length === 0;
	const shift = result.layoutShift.toFixed(4);
	yield* Console.log(
		`${ok ? "ok  " : "FAIL"} ${width}px ${search || "/"} (layout shift ${shift})`,
	);
	for (const problem of result.problems) yield* Console.log(`     ${problem}`);
	return ok;
});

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
		if (!(yield* reportLink(viewport.width, search, result))) failures++;
	}
	return failures;
});

const checkSlowScripts = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
) {
	const slowUrl = new URL("?benchmark=omniscience", origin).href;
	const hidden = yield* staysHiddenWhileSlow(browser, slowUrl);
	yield* Console.log(
		`${hidden ? "ok  " : "FAIL"} slow scripts: the view ${hidden ? "stays hidden" : "showed the default early"}`,
	);
	return hidden;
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
	if (!(yield* checkSlowScripts(browser, origin))) failures++;

	if (failures > 0)
		yield* new BrowserCheckError({
			message: `${failures} shared link checks failed`,
		});
});

await Effect.runPromise(Effect.scoped(main));
