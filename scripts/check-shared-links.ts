// Opens shared links against the prerendered build; fails on a hydration error,
// a view left hidden, or one shown early. See docs/browser-checks.md.

import { Console, Effect, Schema } from "effect";
import type { Browser, Locator, Page } from "playwright-core";
import {
	browserOperation,
	browserRead,
	openBrowserPage,
	BrowserCheckError,
	launchBrowser,
	routeRequests,
	siteOrigin,
} from "./effects/browser.ts";
import { listProblems } from "./shared-link-lists.ts";
import {
	LINKS,
	pathOf,
	type SharedLink,
	WRAPPED_ROWS,
} from "./shared-links.ts";

const VIEWPORTS = [
	{ width: 1440, height: 900 },
	{ width: 390, height: 844 },
	{ width: 1280, height: 800 },
	{ width: 752, height: 900 },
	{ width: 360, height: 800 },
];

/** Long enough for the view to show and the jump to a linked chart to settle. */
const SETTLE_MS = 1500;

const PAGES_AT_ONCE = 6;

/** How far from its place the page may land: rounding. */
const LANDING_SLACK_PX = 1;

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
	/** How far the page has scrolled, and the charts' top from the window's. */
	scrolledPx: Schema.Finite,
	chartsPx: Schema.Finite,
	layoutShift: Schema.Finite,
	/** Each asked-for control's state; null for one the page lacks. */
	controls: Schema.Record(Schema.String, Schema.NullOr(Schema.Boolean)),
});

type Expected = Omit<SharedLink, "page" | "search">;

/** What is wrong with where the page landed: a chart's link puts the charts at
 * the top of the window, and any other stays at the top of the page. */
function landingProblems(
	{ scrolledPx, chartsPx }: typeof LinkState.Type,
	{ onChart = false }: Expected,
): string[] {
	const off = Math.round(onChart ? chartsPx : scrolledPx);
	if (Math.abs(off) <= LANDING_SLACK_PX) return [];
	return [
		`the page lands ${off} px from ${onChart ? "the charts" : "its top"}`,
	];
}

/** The URL keeps the chart, pins and camera that the link names. */
function urlProblems(page: Page, search: string): string[] {
	const now = new URL(page.url()).searchParams;
	return ["chart", "pin", "vs", "camera"]
		.filter((key) => {
			const wanted = new URLSearchParams(search).get(key);
			return wanted !== null && now.get(key) !== wanted;
		})
		.map((key) => `the URL lost ${key}`);
}

function readLinkState(
	page: Page,
	{ shows, controls = {} }: Pick<Expected, "shows" | "controls">,
) {
	return browserRead(LinkState, "Read link state", () =>
		page.evaluate(
			({ selector, names }) => ({
				controls: Object.fromEntries(
					names.map((name) => {
						const control = Array.from(
							document.querySelectorAll("label, button"),
						).find((el) => el.textContent?.trim() === name);
						const box = control?.querySelector("input");
						const pressed = control?.getAttribute("aria-pressed");
						return [
							name,
							box?.checked ?? (pressed ? pressed === "true" : null),
						];
					}),
				),
				pending: "viewPending" in document.documentElement.dataset,
				shown: document.querySelector(selector) !== null,
				picked: document.querySelector<HTMLSelectElement>(
					'select[aria-label="Benchmark that defines a task"]',
				)?.selectedOptions[0]?.textContent,
				sidewaysPx:
					document.documentElement.scrollWidth -
					document.documentElement.clientWidth,
				scrolledPx: scrollY,
				chartsPx:
					document.getElementById("charts")?.getBoundingClientRect().top ?? 0,
				layoutShift: window.layoutShift,
			}),
			{ selector: shows, names: Object.keys(controls) },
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

function controlProblems(
	state: typeof LinkState.Type,
	controls: Record<string, boolean>,
) {
	return Object.entries(controls)
		.filter(([name, on]) => state.controls[name] !== on)
		.map(([name, on]) => `"${name}" is ${state.controls[name]}, not ${on}`);
}

function stateProblems(
	state: typeof LinkState.Type,
	{ benchmark, shows, controls = {} }: Expected,
) {
	const problems: string[] = [];
	if (state.pending) problems.push("the view is still hidden");
	if (!state.shown) problems.push(`the page does not show ${shows}`);
	if (state.sidewaysPx > 0)
		problems.push(`the page scrolls ${state.sidewaysPx} px sideways`);
	if (state.picked !== benchmark)
		problems.push(`benchmark is ${state.picked}, not ${benchmark}`);
	return [...problems, ...controlProblems(state, controls)];
}

/** Opens one link; returns what went wrong on it, if anything. */
const checkLink = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	viewport: (typeof VIEWPORTS)[number],
	link: SharedLink,
) {
	const page = yield* openBrowserPage(browser, { viewport });
	const problems = recordProblems(page);
	yield* openLink(page, new URL(pathOf(link), origin).href);
	const state = yield* readLinkState(page, link);
	problems.push(
		...landingProblems(state, link),
		...urlProblems(page, link.search),
		...stateProblems(state, link),
		...(yield* listProblems(page, link)),
	);
	return { problems, layoutShift: state.layoutShift };
}, Effect.scoped);

/** Longer than the 2 s the CSS fallback once waited, shorter than its 10 s. */
const SLOW_BUNDLE_MS = 3000;

/** Whether everything that a shared link's view changes is out of sight. */
const readHidden = Effect.fnUntraced(function* (page: Page, url: string) {
	yield* browserOperation("goto", () =>
		page.goto(url, { waitUntil: "commit" }),
	);
	yield* browserOperation("waitForTimeout", () =>
		page.waitForTimeout(SLOW_BUNDLE_MS - 500),
	);
	return yield* browserRead(Schema.Boolean, "Read view visibility", () =>
		page.evaluate(() => {
			const parts = Array.from(
				document.querySelectorAll('[data-view-dependent], a[href^="/plans"]'),
			);
			if (parts.length === 0) throw new Error("No view-dependent element");
			return parts.every(
				(part) => getComputedStyle(part).visibility === "hidden",
			);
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
	return yield* Effect.raceFirst(readHidden(page, url), routeFailed);
}, Effect.scoped);

const reportLink = Effect.fnUntraced(function* (
	width: number,
	path: string,
	result: { problems: string[]; layoutShift: number },
) {
	const ok = result.problems.length === 0;
	const shift = result.layoutShift.toFixed(4);
	yield* Console.log(
		`${ok ? "ok  " : "FAIL"} ${width}px /${path} (layout shift ${shift})`,
	);
	for (const problem of result.problems) yield* Console.log(`     ${problem}`);
	return ok;
});

/** Each link at each width, several at a time: most of a visit is waiting. */
const checkLinks = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
) {
	const visits = VIEWPORTS.flatMap((viewport) =>
		LINKS.map((link) => ({ viewport, link })),
	);
	const passed = yield* Effect.forEach(
		visits,
		({ viewport, link }) =>
			checkLink(browser, origin, viewport, link).pipe(
				Effect.flatMap((result) =>
					reportLink(viewport.width, pathOf(link), result),
				),
			),
		{ concurrency: PAGES_AT_ONCE },
	);
	return passed.filter((ok) => !ok).length;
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

function rowHeight(dot: Locator) {
	return browserRead(Schema.Finite, "Read row height", () =>
		dot.evaluate(
			(el) => el.closest("svg")?.parentElement?.getBoundingClientRect().height,
		),
	);
}

/** Whether the model and plan in a dot's row run past one line. */
function rowWraps(dot: Locator) {
	return browserRead(Schema.Boolean, "Read row wrapping", () =>
		dot.evaluate((el) => {
			const name = el.closest("svg")?.parentElement?.firstElementChild;
			if (!name) throw new Error("No row name");
			const lineHeight = Number.parseFloat(getComputedStyle(name).lineHeight);
			return name.getBoundingClientRect().height >= 2 * lineHeight;
		}),
	);
}

/** Focuses one dot; names it if its reading resizes its row. */
const resizeOnRead = Effect.fnUntraced(function* (dot: Locator) {
	const before = yield* rowHeight(dot);
	yield* browserOperation("focus", () => dot.focus());
	const after = yield* rowHeight(dot);
	const name = yield* browserOperation("getAttribute", () =>
		dot.getAttribute("aria-label"),
	);
	yield* browserOperation("blur", () => dot.blur());
	return after === before ? [] : [`${name}: ${before} px, then ${after} px`];
});

/** A row that grows or shrinks when read moves its dot from under a finger. */
const checkWrappedRows = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	{ width, search }: (typeof WRAPPED_ROWS)[number],
) {
	const page = yield* openBrowserPage(browser, {
		viewport: { width, height: 844 },
	});
	yield* openLink(page, new URL(search, origin).href);
	const dots = yield* browserOperation("Find cost dots", () =>
		page.locator('#ranked-cost [role="button"]').all(),
	);
	// With no wrapped row, reading a dot could not move one: nothing is tested.
	const wrapped = (yield* Effect.forEach(dots, rowWraps)).filter(Boolean);
	const resized = (yield* Effect.forEach(dots, resizeOnRead)).flat();
	const ok = wrapped.length > 0 && resized.length === 0;
	yield* Console.log(
		`${ok ? "ok  " : "FAIL"} ${width}px ${search}: ${resized.length} of ${dots.length} dots resize their row when read, ${wrapped.length} on wrapped rows`,
	);
	for (const problem of resized) yield* Console.log(`     ${problem}`);
	return ok;
}, Effect.scoped);

const main = Effect.gen(function* () {
	const origin = yield* siteOrigin();
	const browser = yield* launchBrowser();
	let failures = yield* checkLinks(browser, origin);
	if (!(yield* checkSlowScripts(browser, origin))) failures++;
	for (const view of WRAPPED_ROWS)
		if (!(yield* checkWrappedRows(browser, origin, view))) failures++;

	if (failures > 0)
		yield* new BrowserCheckError({
			message: `${failures} shared link checks failed`,
		});
});

await Effect.runPromise(Effect.scoped(main));
