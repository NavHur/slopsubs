// Opens a phone page under simulated network and CPU limits, recording paint.

import { Deferred, Effect } from "effect";
import type { Browser, Page, Route } from "playwright-core";
import { browserOperation, routeRequests } from "./effects/browser.ts";

const PHONE = { width: 390, height: 844 };
export type Throttle = {
	latencyMs: number;
	downloadBytesPerSec: number;
	uploadBytesPerSec: number;
	cpuSlowdown: number;
};
/** DNS, TCP, and TLS before the first request to a new origin. Chromium's
 * throttle adds latency per request only, which would make a third-party
 * origin look free. */
const CONNECT_RTTS = 3;

/** Collects layout shifts and the largest paint from the first byte on. */
function observePaint() {
	const paint = { cls: 0, lcp: 0 };
	window.paintStats = paint;
	new PerformanceObserver((list) => {
		for (const entry of list.getEntries()) {
			if (!entry.hadRecentInput) paint.cls += entry.value ?? 0;
		}
	}).observe({ type: "layout-shift", buffered: true });
	new PerformanceObserver((list) => {
		paint.lcp = list.getEntries().at(-1)?.startTime ?? paint.lcp;
	}).observe({ type: "largest-contentful-paint", buffered: true });
}

export function continueRoute(route: Route) {
	return browserOperation("Continue request", () => route.continue());
}

/** Holds each other origin's first request for a connection setup; returns a
 * watcher that fails if a held request cannot continue: race the work on it. */
const chargeConnectionSetup = Effect.fnUntraced(function* (
	page: Page,
	ownOrigin: string,
	throttle: Throttle,
) {
	const setupMs = CONNECT_RTTS * throttle.latencyMs;
	const connections = new Map<string, Deferred.Deferred<void>>();
	const awaitConnection = Effect.fnUntraced(function* (origin: string) {
		const known = connections.get(origin);
		if (known) {
			yield* Deferred.await(known);
			return;
		}
		const connected = yield* Deferred.make<void>();
		connections.set(origin, connected);
		yield* Effect.sleep(setupMs);
		yield* Deferred.succeed(connected, undefined);
	});
	return yield* routeRequests(
		page,
		(url) => url.origin !== ownOrigin,
		(route) =>
			awaitConnection(new URL(route.request().url()).origin).pipe(
				Effect.andThen(continueRoute(route)),
			),
	);
});

export const throttledPage = Effect.fnUntraced(function* (
	browser: Browser,
	url: string,
	throttle: Throttle,
) {
	const context = yield* Effect.acquireRelease(
		browserOperation("Open paint context", () =>
			browser.newContext({ viewport: PHONE, colorScheme: "light" }),
		),
		(opened) =>
			browserOperation("Close paint context", () => opened.close()).pipe(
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
