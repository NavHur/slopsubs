// Measures paint, layout shift, font arrival, and the section nav's reveal
// on the built site. Build first; see README.md, "Paint Metrics".

import { parseArgs } from "node:util";
import { Console, Effect, Schema, Struct } from "effect";
import type { Browser, Page, Request } from "playwright-core";
import { PINNABLE_CHARTS } from "../src/lib/pinnable-charts.ts";
import { requireValue } from "../src/lib/requireValue.ts";
import { commandOptions } from "./effects/arguments.ts";
import {
	browserOperation,
	browserRead,
	BrowserCheckError,
	launchBrowser,
	siteOrigin,
} from "./effects/browser.ts";
import { linkClearance, SETTLE_MS } from "./font-clearance.ts";
import { CLEARANCE_TOLERANCE_PX } from "./link-clearance.ts";
import { type Throttle, throttledPage } from "./paint-page.ts";
import { median, requirePainted } from "./paint-stats.ts";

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
	throttle: Schema.Literals(Struct.keys(THROTTLES)),
});

type PaintSample = {
	firstPaintMs: number;
	fcpMs: number;
	lcpMs: number;
	cls: number;
	fontsDoneMs: number;
};

const loadSettled = Effect.fnUntraced(function* (page: Page, url: string) {
	const response = yield* browserOperation("goto", () =>
		page.goto(url, { waitUntil: "networkidle" }),
	);
	if (!response?.ok()) {
		yield* new BrowserCheckError({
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
function fontArrival(request: Request) {
	return browserRead(FontTiming, "Read font timing", () =>
		Promise.resolve(request.timing()),
	).pipe(Effect.map((timing) => timing.startTime + timing.responseEnd));
}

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
			if (!window.paintStats) throw new Error("No paint was observed");
			const { cls, lcp } = window.paintStats;
			const [firstPaint] = performance.getEntriesByName("first-paint");
			const [fcp] = performance.getEntriesByName("first-contentful-paint");
			return {
				firstPaintMs: firstPaint?.startTime ?? Number.NaN,
				fcpMs: fcp?.startTime ?? Number.NaN,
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

function summarize(samples: PaintSample[]) {
	const keys = Struct.keys(requireValue(samples[0], "first paint sample"));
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

const readOptions = commandOptions(
	Options,
	() =>
		parseArgs({
			options: {
				runs: { type: "string", default: "5" },
				throttle: { type: "string", default: "mobile" },
			},
		}).values,
);

const reportPaint = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	{ runs, throttle }: typeof Options.Type,
) {
	const samples: PaintSample[] = [];
	for (let run = 0; run < runs; run++) {
		samples.push(yield* samplePaint(browser, origin, THROTTLES[throttle]));
	}
	yield* Console.log(
		`Paint over ${runs} cold loads of /, ${throttle} throttle:`,
	);
	yield* Console.table(summarize(samples));
});

const readClearances = Effect.fnUntraced(function* (
	browser: Browser,
	origin: string,
	throttle: Throttle,
) {
	const clearance: Record<string, number> = {};
	for (const id of PINNABLE_CHARTS) {
		const px = yield* linkClearance(browser, origin, id, throttle);
		clearance[id] = Math.round(px * 10) / 10;
	}
	return clearance;
});

const main = Effect.gen(function* () {
	const args = yield* readOptions;
	const origin = yield* siteOrigin();
	const browser = yield* launchBrowser();
	yield* reportPaint(browser, origin, args);
	const clearance = yield* readClearances(
		browser,
		origin,
		THROTTLES[args.throttle],
	);
	yield* Console.log("Current section link's clearance from a fade, px:");
	yield* Console.table(clearance);
	const hidden = Object.entries(clearance).filter(
		([, px]) => px < -CLEARANCE_TOLERANCE_PX,
	);
	if (hidden.length > 0) {
		yield* new BrowserCheckError({
			message: `Faded or hidden: ${hidden.map(([id]) => id).join(", ")}`,
		});
	}
});
await Effect.runPromise(Effect.scoped(main));
