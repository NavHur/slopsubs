import { Effect } from "effect";
import { FetchHttpClient } from "effect/http";
import { describe, expect, it, vi } from "vite-plus/test";
import { getText } from "./http.ts";

const URL = "https://example.com/eval";

function fetchPage() {
	return Promise.resolve(new Response("<html>page</html>"));
}

describe("import HTTP client", () => {
	it("reports a redirect as a failed eval page", async () => {
		const redirect = new Response(null, {
			status: 302,
			headers: { location: "/renamed" },
		});
		const fetch = vi.fn<typeof globalThis.fetch>(() =>
			Promise.resolve(redirect),
		);
		await expect(
			Effect.runPromise(
				getText(URL, { rejectRedirects: true }).pipe(
					Effect.provide(FetchHttpClient.layer),
					Effect.provideService(FetchHttpClient.Fetch, fetch),
				),
			),
		).rejects.toMatchObject({
			_tag: "RemoteStatusError",
			status: 302,
			url: URL,
		});
		expect(fetch).toHaveBeenCalledWith(
			expect.any(globalThis.URL),
			expect.objectContaining({ redirect: "manual" }),
		);
	});

	it("reads the successful response body", async () => {
		await expect(
			Effect.runPromise(
				getText(URL).pipe(
					Effect.provide(FetchHttpClient.layer),
					Effect.provideService(FetchHttpClient.Fetch, fetchPage),
				),
			),
		).resolves.toBe("<html>page</html>");
	});
});
