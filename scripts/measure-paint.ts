// Measures paint, layout shift, font arrival, and the section nav's reveal
// on the built site. Build first; see README.md, "Paint Metrics".

import { parseArgs } from "node:util";
import { Deferred, Effect, Schema } from "effect";
import {
	type Browser,
	type Page,
	type Request,
	type Route,
} from "playwright-core";
import { PINNABLE_CHARTS } from "../src/lib/pinnable-charts.ts";
import { commandOptions } from "./effects/arguments.ts";
import {
	browserOperation,
	browserRead,
	BrowserCheckError,
	launchBrowser,
	routeRequests,
	siteOrigin,
} from "./effects/browser.ts";
import { readLinkClearance } from "./link-clearance.ts";
import { median, requirePainted } from "./paint-stats.ts";

const PHONE = { width: 390, height: 844 };
type Throttle = {
	latencyMs: number;
	downloadBytesPerSec: number;
	uploadBytesPerSec: number;
	cpuSlowdown: number;
};
const KBPS = 1024 / 8;
/** Lighthouse's simulated networks and CPUs.
 * ceiling: Chromium splits bandwidth evenly where HTTP/2 sends CSS before a
 * preloaded font; a WebPageTest run on the deployed site is the upgrade. */
const THROTTLES = {
	mobile: {
		latencyMs: 150,
		downloadBytesPerSec: 1638 * KBPS,
		uploadBytesPerSec: 750 * KBPS,
		cpuSlowdown: 4,
	},
	desktop: {
		latencyMs: 40,
		downloadBytesPerSec: 10240 * KBPS,
		uploadBytesPerSec: 10240 * KBPS,
		cpuSlowdown: 1,
	},
} satisfies Record<string, Throttle>;
const Options = Schema.Struct({
	runs: Schema.NumberFromString.check(
		Schema.isInt(),
		Schema.isGreaterThan(0),
		Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER),
	),
	throttle: Schema.Literals(
		Object.keys(THROTTLES) as (keyof typeof THROTTLES)[],
	),
});

/** DNS, TCP, and TLS before the first request to a new origin. Chromium's
 * throttle adds latency per request only, which would make a third-party
 * origin look free. */
const CONNECT_RTTS = 3;
/** Late shifts (a font swap) land after network idle; wait this long for them. */
const SETTLE_MS = 1000;
/** ScrollRow.tsx's FADE_PX; Node cannot load that JSX module. */
const FADE_PX = 24;
/** ScrollRow.tsx's EDGE_SLACK_PX; Node cannot load that JSX module. */
const EDGE_SLACK_PX = 2;
/** Sub-pixel rounding below the fade's edge that still counts as clear. */
const CLEARANCE_TOLERANCE_PX = 0.5;
const NAV = 'nav[aria-label="Charts"]';

type PaintSample = {
	firstPaintMs: number;
	fcpMs: number;
	lcpMs: number;
	cls: number;
	fontsDoneMs: number;
};

/** Collects layout shifts and the largest paint from the first byte on. */
function observePaint() {
	const paint = { cls: 0, lcp: 0 };
	Object.assign(window, { __paint: paint });
	new PerformanceObserver((list) => {
		for (const entry of list.getEntries() as (PerformanceEntry & {
			value: number;
			hadRecentInput: boolean;
		})[]) {
			if (!entry.hadRecentInput) paint.cls += entry.value;
		}
	}).observe({ type: "layout-shift", buffered: true });
	new PerformanceObserver((list) => {
		paint.lcp = list.getEntries().at(-1)?.startTime ?? paint.lcp;
	}).observe({ type: "largest-contentful-paint", buffered: true });
}

const continueRoute = (route: Route) =>
	browserOperation("Continue request", () => route.continue());

/** Holds each other origin's first request for a connection setup; returns a
 * watcher that fails if a held request cannot continue: race the work on it. */
const chargeConnectionSetup = Effect.fnUntraced(function* (
	page: Page,
	siteOrigin: string,
	throttle: Throttle,
) {
	const setupMs = CONNECT_RTTS * throttle.latencyMs;
	const connections = new Map<string, Deferred.Deferred<void>>();
	const awaitConnection = Effect.fnUntraced(function* (origin: string) {
		const known = connections.get(origin);
		if (known) return yield* Deferred.await(known);
		const connected = yield* Deferred.make<void>();
		connections.set(origin, connected);
		yield* Effect.sleep(setupMs);
		yield* Deferred.succeed(connected, undefined);
	});
	return yield* routeRequests(
		page,
		(url) => url.origin !== siteOrigin,
		(route) =>
			awaitConnection(new URL(route.request().url()).origin).pipe(
				Effect.andThen(continueRoute(route)),
			),
	);
});

const throttledPage = Effect.fnUntraced(function* (
	browser: Browser,
	url: string,
	throttle: Throttle,
) {
	const context = yield* Effect.acquireRelease(
		browserOperation("Open paint context", () =>
			browser.newContext({ viewport: PHONE, colorScheme: "light" }),
		),
		(context) =>
			browserOperation("Close paint context", () => context.close()).pipe(
				Effect.orDie,
			),
	);
	const page = yield* browserOperation("newPage", () => context.newPage());
	const cdp = yield* browserOperation("newCDPSession", () =>
		context.newCDPSession(page),
	);
	yield* browserOperation("send", () =>
		cdp.send("Network.emulateNetworkConditions", {
			offline: false,
			latency: throttle.latencyMs,
			downloadThroughput: throttle.downloadBytesPerSec,
			uploadThroughput: throttle.uploadBytesPerSec,
		}),
	);
	yield* browserOperation("send", () =>
		cdp.send("Emulation.setCPUThrottlingRate", {
			rate: throttle.cpuSlowdown,
		}),
	);
	const setupFailed = yield* chargeConnectionSetup(
		page,
		new URL(url).origin,
		throttle,
	);
	yield* browserOperation("addInitScript", () =>
		page.addInitScript(observePaint),
	);
	return { page, setupFailed };
});

const loadSettled = Effect.fnUntraced(function* (page: Page, url: string) {
	const response = yield* browserOperation("goto", () =>
		page.goto(url, { waitUntil: "networkidle" }),
	);
	if (!response?.ok()) {
		return yield* new BrowserCheckError({
			message: `${url} answered ${response?.status()}: build first`,
		});
	}
	yield* browserOperation("evaluate", () =>
		page.evaluate(() => document.fonts.ready),
	);
	yield* browserOperation("waitForTimeout", () =>
		page.waitForTimeout(SETTLE_MS),
	);
});

/** The web font requests that finished, in arrival order. */
function recordFontRequests(page: Page): Request[] {
	const fonts: Request[] = [];
	page.on("requestfinished", (request) => {
		if (request.resourceType() === "font") fonts.push(request);
	});
	return fonts;
}

const FontTiming = Schema.Struct({
	startTime: Schema.Finite,
	responseEnd: Schema.Finite,
});

/** When the font finished arriving, in epoch ms. */
const fontArrival = (request: Request) =>
	browserRead(FontTiming, "Read font timing", async () =>
		request.timing(),
	).pipe(Effect.map((timing) => timing.startTime + timing.responseEnd));

const PaintMetrics = Schema.Struct({
	firstPaintMs: Schema.Number,
	fcpMs: Schema.Number,
	lcpMs: Schema.Number,
	cls: Schema.Finite,
	timeOrigin: Schema.Finite,
});

const measurePaint = Effect.fnUntraced(function* (
	page: Page,
	url: string,
	fonts: Request[],
) {
	yield* loadSettled(page, url);
	const sample = yield* browserRead(PaintMetrics, "Read paint metrics", () =>
		page.evaluate(() => {
			const { cls, lcp } = (
				window as unknown as { __paint: { cls: number; lcp: number } }
			).__paint;
			const paintAt = (name: string) =>
				performance.getEntriesByName(name)[0]?.startTime ?? Number.NaN;
			return {
				firstPaintMs: paintAt("first-paint"),
				fcpMs: paintAt("first-contentful-paint"),
				lcpMs: lcp,
				cls,
				timeOrigin: performance.timeOrigin,
			};
		}),
	);
	if (fonts.length === 0) {
		return yield* new BrowserCheckError({
			message: `${url} requested no web font (woff2) to time`,
		});
	}
	yield* requirePainted(url, sample);
	const arrivals = yield* Effect.forEach(fonts, fontArrival);
	const { timeOrigin, ...paint } = sample;
	return {
		...paint,
		fontsDoneMs: Math.max(...arrivals) - timeOrigin,
	} satisfies PaintSample;
});

const samplePaint = Effect.fnUntraced(function* (
	browser: Browser,
	url: string,
	throttle: Throttle,
) {
	const { page, setupFailed } = yield* throttledPage(browser, url, throttle);
	const fonts = recordFontRequests(page);
	return yield* Effect.raceFirst(measurePaint(page, url, fonts), setupFailed);
}, Effect.scoped);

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
			({ nav, section }) => {
				const current = document.querySelector<HTMLAnchorElement>(
					`${nav} [aria-current]`,
				);
				const linked =
					current && new URL(current.href).searchParams.get("chart");
				return (
					!("viewPending" in document.documentElement.dataset) &&
					linked === section &&
					document.fonts.status === "loading"
				);
			},
			{ nav: NAV, section },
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
		return yield* new BrowserCheckError({
			message: section + " hidden before font swap",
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
const linkClearance = Effect.fnUntraced(function* (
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

function summarize(samples: PaintSample[]) {
	const keys = Object.keys(samples[0]) as (keyof PaintSample)[];
	return Object.fromEntries(
		keys.map((key) => {
			const values = samples.map((sample) => sample[key]);
			const digits = key === "cls" ? 4 : 0;
			return [
				key,
				{
					median: Number(median(values).toFixed(digits)),
					min: Number(Math.min(...values).toFixed(digits)),
					max: Number(Math.max(...values).toFixed(digits)),
				},
			];
		}),
	);
}

const main = Effect.gen(function* () {
	const args = yield* commandOptions(
		Options,
		() =>
			parseArgs({
				options: {
					runs: { type: "string", default: "5" },
					throttle: { type: "string", default: "mobile" },
				},
			}).values,
	);
	const runs = args.runs;
	const throttle = THROTTLES[args.throttle];
	const origin = yield* siteOrigin();
	const browser = yield* launchBrowser();
	const samples: PaintSample[] = [];
	for (let run = 0; run < runs; run++) {
		samples.push(yield* samplePaint(browser, origin, throttle));
	}
	console.log(`Paint over ${runs} cold loads of /, ${args.throttle} throttle:`);
	console.table(summarize(samples));

	const clearance: Record<string, number> = {};
	for (const id of PINNABLE_CHARTS) {
		const px = yield* linkClearance(browser, origin, id, throttle);
		clearance[id] = Math.round(px * 10) / 10;
	}
	console.log("Current section link's clearance from a fade, px:");
	console.table(clearance);
	const hidden = Object.entries(clearance).filter(
		([, px]) => px < -CLEARANCE_TOLERANCE_PX,
	);
	if (hidden.length > 0) {
		return yield* new BrowserCheckError({
			message: `Faded or hidden: ${hidden.map(([id]) => id).join(", ")}`,
		});
	}
});
await Effect.runPromise(Effect.scoped(main));
