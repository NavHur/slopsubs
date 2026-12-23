import assert from "node:assert/strict";
import { Data, Deferred, Effect, FiberSet, Schema } from "effect";
import {
	chromium,
	type Browser,
	type LaunchOptions,
	type Page,
} from "playwright-core";
import { closeSite, originOf, serveSite } from "../serve-site.ts";

export class BrowserOperationError extends Data.TaggedError(
	"BrowserOperationError",
)<{
	operation: string;
	cause: unknown;
}> {
	override get message() {
		return `${this.operation}: ${String(this.cause)}`;
	}
}

export function browserOperation<A>(operation: string, run: () => Promise<A>) {
	return Effect.tryPromise({
		try: run,
		catch: (cause) => new BrowserOperationError({ operation, cause }),
	});
}

/** Values serialized out of Chromium cross a wire boundary. A value that does
 * not decode fails as the operation, with the SchemaError as its cause. */
export function browserRead<S extends Schema.Constraint, A>(
	schema: S,
	operation: string,
	run: () => Promise<A>,
) {
	return browserOperation(operation, run).pipe(
		Effect.flatMap((value) =>
			Schema.decodeUnknownEffect(schema)(value).pipe(
				Effect.mapError(
					(cause) => new BrowserOperationError({ operation, cause }),
				),
			),
		),
	);
}

/** The part of a page that routing uses. */
type RoutablePage<R> = {
	route: (
		url: Parameters<Page["route"]>[0],
		handler: (route: R) => void,
	) => Promise<Awaited<ReturnType<Page["route"]>> | void>;
};

/** Handlers run in the caller's scope, so closing it interrupts them quietly.
 * The returned effect never succeeds and fails with the first handler failure. */
export const routeRequests = Effect.fnUntraced(function* <R>(
	page: RoutablePage<R>,
	url: Parameters<Page["route"]>[0],
	handle: (route: R) => Effect.Effect<void, BrowserOperationError>,
) {
	const failed = yield* Deferred.make<never, BrowserOperationError>();
	const runHandler = yield* FiberSet.makeRuntime();
	yield* browserOperation("route", () =>
		page.route(url, (route) => {
			runHandler(
				handle(route).pipe(
					Effect.catchCause((cause) => Deferred.failCause(failed, cause)),
				),
			);
		}),
	);
	return Deferred.await(failed);
});

export function launchBrowser(options?: LaunchOptions) {
	return Effect.acquireRelease(
		browserOperation("Launch Chromium", () => chromium.launch(options)),
		(browser) =>
			browserOperation("Close Chromium", () => browser.close()).pipe(
				Effect.orDie,
			),
	);
}

export function siteOrigin(explicit?: string) {
	return explicit
		? Effect.succeed(explicit)
		: Effect.acquireRelease(serveSite, closeSite).pipe(
				Effect.flatMap(originOf),
			);
}

export function openBrowserPage<
	P extends { close: () => Promise<void> },
	O = Parameters<Browser["newPage"]>[0],
>(browser: { newPage: (options?: O) => Promise<P> }, options?: O) {
	return Effect.acquireRelease(
		browserOperation("Open browser page", () => browser.newPage(options)),
		(page) =>
			browserOperation("Close browser page", () => page.close()).pipe(
				Effect.orDie,
			),
	);
}

export class BrowserCheckError extends Data.TaggedError("BrowserCheckError")<{
	message: string;
	cause?: unknown;
}> {}

function browserCheck(check: () => void) {
	return Effect.try({
		try: check,
		catch: (cause) => new BrowserCheckError({ message: String(cause), cause }),
	});
}

export function checkTrue(condition: boolean, message?: string) {
	return browserCheck(() => assert.ok(condition, message));
}
export function checkEqual<T>(actual: T, expected: NoInfer<T>) {
	return browserCheck(() => assert.equal(actual, expected));
}
export function checkDeepEqual<T>(actual: T, expected: NoInfer<T>) {
	return browserCheck(() => assert.deepEqual(actual, expected));
}
