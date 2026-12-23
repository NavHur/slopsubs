// Whether a linked section's nav link stays clear of the fades while the web
// fonts load and after they swap in.

import { Deferred, Effect, Schema } from "effect";
import type { Browser, Page } from "playwright-core";
import {
	browserOperation,
	browserRead,
	BrowserCheckError,
	routeRequests,
} from "./effects/browser.ts";
import {
	CLEARANCE_TOLERANCE_PX,
	EDGE_SLACK_PX,
	FADE_PX,
	readLinkClearance,
} from "./link-clearance.ts";
import { continueRoute, type Throttle, throttledPage } from "./paint-page.ts";

/** Long enough after the fonts land for the nav to settle. */
export const SETTLE_MS = 1000;
const NAV = 'nav[aria-label="Charts"]';

/** Holds every font request until `release` runs; `fontsFailed` fails if a
 * held request cannot continue. */
const holdFonts = Effect.fnUntraced(function* (page: Page) {
	const gate = yield* Deferred.make<void>();
	const fontsFailed = yield* routeRequests(page, "**/*.woff2", (route) =>
		Deferred.await(gate).pipe(Effect.andThen(continueRoute(route))),
	);
	return { release: Deferred.succeed(gate, undefined), fontsFailed };
});

/** Waits until the page has jumped to the linked section, which is when
 * ScrollRow reveals its link, with the fonts still held. */
const waitForFallbackReveal = Effect.fnUntraced(function* (
	page: Page,
	section: string,
) {
	yield* browserOperation("waitForFunction", () =>
		page.waitForFunction(
			({ nav, wanted }) => {
				const current = document.querySelector<HTMLAnchorElement>(
					`${nav} [aria-current]`,
				);
				const linked =
					current && new URL(current.href).searchParams.get("chart");
				return (
					!("viewPending" in document.documentElement.dataset) &&
					linked === wanted &&
					document.fonts.status === "loading"
				);
			},
			{ nav: NAV, wanted: section },
		),
	);
	const clearance = yield* browserRead(
		Schema.Finite,
		"Fallback link clearance",
		() =>
			page.evaluate(readLinkClearance, {
				nav: NAV,
				fadePx: FADE_PX,
				slackPx: EDGE_SLACK_PX,
			}),
	);
	if (clearance < -CLEARANCE_TOLERANCE_PX)
		yield* new BrowserCheckError({
			message: `${section} hidden before font swap`,
		});
});

/** Lets the fonts arrive, then measures. */
const measureClearance = Effect.fnUntraced(function* (page: Page) {
	yield* browserOperation("evaluate", () =>
		page.evaluate(() => document.fonts.ready),
	);
	yield* browserOperation("waitForTimeout", () =>
		page.waitForTimeout(SETTLE_MS),
	);
	return yield* browserRead(Schema.Finite, "Read link clearance", () =>
		page.evaluate(readLinkClearance, {
			nav: NAV,
			fadePx: FADE_PX,
			slackPx: EDGE_SLACK_PX,
		}),
	);
});

/** Opens a link to the section with its fonts held until the reveal has run in the
 * fallback face, then lets them arrive and measures. */
export const linkClearance = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	section: string,
	throttle: Throttle,
) {
	const url = `${origin}?chart=${section}`;
	const { page, setupFailed } = yield* throttledPage(browser, url, throttle);
	const { release, fontsFailed } = yield* holdFonts(page);
	const measured = Effect.gen(function* () {
		yield* browserOperation("goto", () =>
			page.goto(url, { waitUntil: "domcontentloaded" }),
		);
		yield* waitForFallbackReveal(page, section);
		yield* release;
		return yield* measureClearance(page);
	}).pipe(Effect.ensuring(release));
	return yield* Effect.raceAllFirst([measured, setupFailed, fontsFailed]);
}, Effect.scoped);
