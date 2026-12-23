import { Effect, Schema } from "effect";
import type { Page } from "playwright-core";
import { describe, expect, it, vi } from "vite-plus/test";
import {
	BrowserCheckError,
	browserOperation,
	browserRead,
	openBrowserPage,
	routeRequests,
} from "./browser.ts";

type FakeRoute = { continue: () => Promise<void> };
type Handler = (route: FakeRoute) => void;

/** A page that keeps the handlers routed on it. */
function routingPage() {
	const handlers: Handler[] = [];
	const page = {
		route: (_url: Parameters<Page["route"]>[0], run: Handler) => {
			handlers.push(run);
			return Promise.resolve();
		},
	};
	return { page, handlers };
}

describe("browser effects", () => {
	it("releases a page when an interaction fails", async () => {
		const close = vi.fn<() => Promise<void>>().mockResolvedValue();
		const browser = { newPage: () => Promise.resolve({ close }) };
		const program = Effect.gen(function* () {
			yield* openBrowserPage(browser);
			return yield* new BrowserCheckError({ message: "interaction failed" });
		});
		await expect(
			Effect.runPromise(Effect.scoped(program)),
		).rejects.toMatchObject({
			_tag: "BrowserCheckError",
			message: "interaction failed",
		});
		expect(close).toHaveBeenCalledOnce();
	});

	it("fails before a malformed observation reaches the report", async () => {
		await expect(
			Effect.runPromise(
				browserRead(Schema.Int, "read count", () => Promise.resolve("4")),
			),
		).rejects.toMatchObject({
			_tag: "BrowserOperationError",
			operation: "read count",
			cause: { _tag: "SchemaError" },
		});
	});

	it("keeps the browser rejection's cause", async () => {
		const cause = new Error("closed");
		await expect(
			Effect.runPromise(
				browserRead(Schema.Int, "read count", () => Promise.reject(cause)),
			),
		).rejects.toMatchObject({
			_tag: "BrowserOperationError",
			cause,
		});
	});
});

describe("routed requests", () => {
	it("reports a failed route handler to the page's owner", async () => {
		const { page, handlers } = routingPage();
		const cause = new Error("target closed");
		const route = { continue: () => Promise.reject(cause) };
		const program = Effect.gen(function* () {
			const failed = yield* routeRequests(page, "**/*.js", (routed) =>
				browserOperation("continue", () => routed.continue()),
			);
			handlers[0](route);
			return yield* failed;
		});
		await expect(
			Effect.runPromise(Effect.scoped(program)),
		).rejects.toMatchObject({
			_tag: "BrowserOperationError",
			operation: "continue",
			cause,
		});
	});

	it("interrupts a sleeping route handler when its scope closes", async () => {
		const { page, handlers } = routingPage();
		const proceed = vi.fn<() => Promise<void>>().mockResolvedValue();
		const route = { continue: proceed };
		const program = Effect.gen(function* () {
			yield* routeRequests(page, "**/*.js", (routed) =>
				Effect.sleep("30 millis").pipe(
					Effect.andThen(browserOperation("continue", () => routed.continue())),
				),
			);
			// Playwright awaits the callback; a rejection there goes unhandled.
			const handler = vi.fn<Handler>(handlers[0]);
			handler(route);
			expect(handler).toHaveReturnedWith(undefined);
		});
		await Effect.runPromise(Effect.scoped(program));
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(proceed).not.toHaveBeenCalled();
	});
});
