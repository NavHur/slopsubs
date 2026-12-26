// Opens the built page for the browser scripts and waits for it to settle.

import { Effect } from "effect";
import type { Browser, Page } from "playwright-core";
import { browserOperation, openBrowserPage } from "./effects/browser.ts";
import type { ProbeScript } from "./page-probe.ts";

export const VIEWPORTS = {
	desktop: { width: 1440, height: 900 },
	phone: { width: 390, height: 844 },
} as const;
export type ViewportName = keyof typeof VIEWPORTS;

const SETTLE_MS = 40;

/** Two frames and `ms` more, so React commits and the URL catches up. */
export const settle = Effect.fnUntraced(function* (page: Page, ms?: number) {
	yield* browserOperation("evaluate", () =>
		page.evaluate(
			() =>
				new Promise<void>((done) =>
					requestAnimationFrame(() => requestAnimationFrame(() => done())),
				),
		),
	);
	yield* browserOperation("waitForTimeout", () =>
		page.waitForTimeout(ms ?? SETTLE_MS),
	);
});

/** Loads `url` until its fonts are in and the open chart has drawn itself at
 * its own width, which it only learns once the page is hydrated. */
export const loadDrawn = Effect.fnUntraced(function* (page: Page, url: string) {
	yield* browserOperation("goto", () =>
		page.goto(url, { waitUntil: "networkidle" }),
	);
	yield* browserOperation("Wait for the chart", () =>
		page.waitForFunction(() => {
			const plot = document.querySelector<HTMLElement>("[data-chart-width]");
			return (
				plot !== null &&
				Math.abs(
					Number(plot.dataset.chartWidth) - plot.getBoundingClientRect().width,
				) < 1
			);
		}),
	);
	yield* browserOperation("Wait for the fonts", () =>
		page.evaluate(() => document.fonts.ready),
	);
});

/** The page at `url`, ready to use, with `probe` installed before it loads. */
export const openPage = Effect.fnUntraced(function* (
	browser: Browser,
	{
		url,
		viewport,
		probe,
	}: { url: string; viewport: ViewportName; probe?: ProbeScript },
) {
	const page = yield* openBrowserPage(browser, {
		viewport: VIEWPORTS[viewport],
	});
	if (probe)
		yield* browserOperation("addInitScript", () => page.addInitScript(probe));
	yield* loadDrawn(page, url);
	yield* settle(page, 500);
	return page;
});
