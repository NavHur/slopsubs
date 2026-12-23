// Checks the prerendered comparison table fits (no line breaks, no spill) from 360px up,
// and at 1440px that a pinned card lets hover through to the points it covers.

import { Console, Effect, Schema } from "effect";
import type { Browser, Page } from "playwright-core";
import {
	coveredPoint,
	lineBreakProblems,
	showsComparison,
	spillProblems,
} from "./comparison-fit-page.ts";
import {
	browserOperation,
	browserRead,
	openBrowserPage,
	BrowserCheckError,
	launchBrowser,
	siteOrigin,
} from "./effects/browser.ts";

const VIEWPORTS = [
	{ width: 360, height: 800 },
	{ width: 390, height: 844 },
	{ width: 1440, height: 900 },
];

const POINTS =
	'svg[aria-label^="Effective cost per task"] g[role="button"][aria-label*="cost per task"]';
/** Long enough for the tooltip to measure itself and settle in place. */
const SETTLE_MS = 250;

/** The cost a point's label states: "…, effective cost per task $1.42, …". */
const costOf = Effect.fnUntraced(function* (label: string) {
	const cost = label.match(/cost per task \$([\d.]+)/)?.[1];
	if (cost === undefined)
		return yield* new BrowserCheckError({ message: `no cost in "${label}"` });
	return yield* Schema.decodeUnknownEffect(
		Schema.NumberFromString.pipe(Schema.check(Schema.isFinite())),
	)(cost);
});

/**
 * Point pairs to compare, as [pinned, hovered] indexes: the cheapest against
 * the priciest both ways, which shows the widest chip, then a spread of others.
 */
const pairsToCompare = Effect.fnUntraced(function* (labels: readonly string[]) {
	const costs = yield* Effect.forEach(labels, costOf);
	const byCost = labels
		.map((_, i) => i)
		.toSorted((a, b) => costs[a] - costs[b]);
	const cheapest = byCost[0];
	const priciest = byCost[byCost.length - 1];
	const spread: [number, number][] = [0.1, 0.3, 0.5, 0.7, 0.9].map((share) => {
		const at = Math.floor(labels.length * share);
		return [at, (at + Math.floor(labels.length / 3)) % labels.length];
	});
	return [[cheapest, priciest], [priciest, cheapest], ...spread] satisfies [
		number,
		number,
	][];
});

const pinAndHover = Effect.fnUntraced(function* (
	page: Page,
	[pinned, hovered]: [number, number],
) {
	const points = page.locator(POINTS);
	yield* browserOperation("dispatchEvent", () =>
		points.nth(pinned).dispatchEvent("click"),
	);
	yield* browserOperation("dispatchEvent", () =>
		points.nth(hovered).dispatchEvent("mouseover"),
	);
	yield* browserOperation("waitForTimeout", () =>
		page.waitForTimeout(SETTLE_MS),
	);
});

const reportFit = Effect.fnUntraced(function* (
	page: Page,
	pair: string,
	problems: readonly string[],
) {
	const width = page.viewportSize()?.width;
	const verdict = problems.length === 0 ? "ok  " : "FAIL";
	yield* Console.log(`${verdict} ${width}px ${pair}`);
	for (const problem of problems) yield* Console.log(`     ${problem}`);
});

/** What breaks the table's fit in the shown comparison, if anything. */
function readFitProblems(page: Page) {
	return browserRead(
		Schema.Array(Schema.String),
		"Read fit problems",
		async () => {
			if (!(await page.evaluate(showsComparison)))
				return ["no comparison table is shown"];
			const spill = await page.evaluate(spillProblems);
			return [...spill, ...(await page.evaluate(lineBreakProblems))];
		},
	);
}

/** Pins one point, hovers another, and reports whether their table fits. */
const comparisonFits = Effect.fnUntraced(function* (
	page: Page,
	labels: readonly string[],
	[pinned, hovered]: [number, number],
) {
	const points = page.locator(POINTS);
	yield* pinAndHover(page, [pinned, hovered]);
	const problems = yield* readFitProblems(page);
	yield* reportFit(page, `${labels[pinned]} → ${labels[hovered]}`, problems);
	yield* browserOperation("dispatchEvent", () =>
		points.nth(hovered).dispatchEvent("mouseout"),
	);
	yield* browserOperation("press", () => page.keyboard.press("Escape"));
	return problems.length === 0;
});

/** Pins point `pinned` and looks for a point its card covers. */
function coveredWhilePinned(page: Page, pinned: number) {
	const points = page.locator(POINTS);
	const card = page.locator("div.absolute.z-10");
	return browserOperation(
		"Find a covered point in the current plot",
		async () => {
			await points.nth(pinned).dispatchEvent("click");
			await card.getByRole("button", { name: "Close details" }).waitFor();
			await page.waitForTimeout(SETTLE_MS);
			return card.evaluate(coveredPoint, { points: POINTS, pinned });
		},
	);
}

const findCoveredPoint = Effect.fnUntraced(function* (page: Page) {
	const count = yield* browserOperation("Count points", () =>
		page.locator(POINTS).count(),
	);
	for (let pinned = 0; pinned < count; pinned++) {
		const target = yield* coveredWhilePinned(page, pinned);
		if (target) return target;
		yield* browserOperation("press", () => page.keyboard.press("Escape"));
	}
	return yield* new BrowserCheckError({
		message:
			"Current plot must put a pinned card over a noninteractive hovered point",
	});
});

function compactChart(page: Page) {
	const svg = page.locator('svg[aria-label^="Effective cost per task"]');
	return browserOperation("Set compact desktop chart size", async () => {
		await svg.evaluate((element) => {
			const chart = element.parentElement;
			if (!chart) throw new Error("No chart container");
			chart.style.cssText = "width:640px; height:420px; flex:none";
		});
		await page.waitForTimeout(SETTLE_MS);
	});
}

function previewWithMouse(page: Page, target: { x: number; y: number }) {
	const card = page.locator("div.absolute.z-10");
	const close = card.getByRole("button", { name: "Close details" });
	const source = card.getByRole("link");
	return browserOperation("Preview covered point with the mouse", async () => {
		await page.mouse.move(target.x, target.y);
		await card
			.getByRole("columnheader", { name: "Change" })
			.waitFor({ timeout: 3000 });
		await page.mouse.move(0, 0);
		await source.click({ trial: true });
		await close.click();
		// A point the card covered may sit under the close button; leave it
		// so its preview ends too.
		await page.mouse.move(0, 0);
		await card.waitFor({ state: "hidden" });
	});
}

/** A pinned card may cover other plotted points, but must not intercept their hover. */
const checkPinnedHitTesting = Effect.fnUntraced(function* (page: Page) {
	yield* compactChart(page);
	const target = yield* findCoveredPoint(page);
	yield* previewWithMouse(page, target);
});

export function checkPlanTargets(page: Page) {
	return browserOperation("Check expanded plan targets", async () => {
		const panel = page.getByRole("region", { name: "Plans", exact: true });
		const unmeasured = panel.getByText(/^Not yet measured/);
		if (await unmeasured.count()) {
			await unmeasured.click();
			await panel
				.locator('summary[aria-label^="Limits for"]')
				.first()
				.waitFor();
		}
		const targets = panel.locator("a, summary");
		await targets.first().waitFor();
		const small = await targets.evaluateAll((nodes) =>
			nodes
				.filter((node) => node.getBoundingClientRect().height < 24)
				.map((node) => node.textContent),
		);
		if (small.length)
			throw new Error(`Plan targets below 24px: ${small.join(", ")}`);
	});
}

function readPointLabels(page: Page) {
	return browserRead(
		Schema.NonEmptyArray(Schema.String),
		"Read point labels",
		() =>
			page
				.locator(POINTS)
				.evaluateAll((els) =>
					els.map((el) => el.getAttribute("aria-label") ?? ""),
				),
	);
}

/** How many comparisons did not fit. */
const countMisfits = Effect.fnUntraced(function* (page: Page) {
	const labels = yield* readPointLabels(page);
	let failures = 0;
	for (const pair of yield* pairsToCompare(labels)) {
		if (!(yield* comparisonFits(page, labels, pair))) failures++;
	}
	return failures;
});

const checkViewport = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	viewport: (typeof VIEWPORTS)[number],
) {
	const page = yield* openBrowserPage(browser, { viewport });
	yield* browserOperation("goto", () =>
		page.goto(origin, { waitUntil: "networkidle" }),
	);
	const failures = yield* countMisfits(page);

	if (viewport.width === 1440) {
		yield* checkPinnedHitTesting(page);
		yield* checkPlanTargets(page);
	}
	return failures;
}, Effect.scoped);

const main = Effect.gen(function* () {
	const origin = yield* siteOrigin();
	const browser = yield* launchBrowser();
	let failures = 0;
	for (const viewport of VIEWPORTS) {
		failures += yield* checkViewport(browser, origin, viewport);
	}

	if (failures > 0)
		yield* new BrowserCheckError({
			message: `${failures} comparisons did not fit`,
		});
});

if (import.meta.main) await Effect.runPromise(Effect.scoped(main));
