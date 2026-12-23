import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { describe, expect, it, vi } from "vite-plus/test";
import { AA_EVAL_IDS } from "../src/domain/enums.ts";
import { loadAaEvalPages, loadAaPages } from "./aa-page.ts";
import { FileReadError, TextFiles } from "./effects/files.ts";

type EvalLoad = ReturnType<typeof loadAaEvalPages>;
/** A page loader, answered by a fetch that echoes each page's URL. */
type Load<A> = Effect.Effect<
	A,
	Effect.Error<EvalLoad>,
	Effect.Services<EvalLoad>
>;

function fetchPages<A>(status: number, load: Load<A>, files = TextFiles.layer) {
	const fetch = vi.fn<typeof globalThis.fetch>((url) =>
		Promise.resolve(
			new Response(url instanceof URL ? url.href : "<html></html>", {
				status,
			}),
		),
	);
	const pages = Effect.runPromise(
		load.pipe(
			Effect.provide(Layer.mergeAll(files, FetchHttpClient.layer)),
			Effect.provideService(FetchHttpClient.Fetch, fetch),
		),
	);
	return { pages, fetch };
}

function fetchEvalPages(status: number) {
	return fetchPages(status, loadAaEvalPages(new Map()));
}

describe("eval page loader", () => {
	it("returns each eval's page HTML, by eval, on 200", async () => {
		const pages = await fetchEvalPages(200).pages;
		expect([...pages.keys()]).toEqual(AA_EVAL_IDS);
		expect(pages.get("frontierphysics")).toBe(
			"https://artificialanalysis.ai/evaluations/frontierphysics",
		);
	});
	it("throws naming the URL on a non-200 status", async () => {
		await expect(fetchEvalPages(404).pages).rejects.toThrow(
			/^https:\/\/artificialanalysis\.ai\/evaluations\/.+: HTTP 404$/,
		);
	});
	it("throws on any other 2xx and on a redirect instead of following it", async () => {
		await expect(fetchEvalPages(203).pages).rejects.toThrow("HTTP 203");
		const { pages, fetch } = fetchEvalPages(301);
		await expect(pages).rejects.toThrow("HTTP 301");
		expect(fetch).toHaveBeenCalledWith(
			expect.any(URL),
			expect.objectContaining({ redirect: "manual" }),
		);
	});
});

describe("cached eval pages", () => {
	it("associates each cached file with its named eval without fetching", async () => {
		const contents = new Map([
			["physics.html", "<html>physics</html>"],
			["briefcase.html", "<html>briefcase</html>"],
		]);
		const files = Layer.effect(
			TextFiles,
			Effect.map(TextFiles, (service) => ({
				...service,
				read: (path: string | URL) => {
					const content = contents.get(String(path));
					return content === undefined
						? Effect.fail(
								new FileReadError({
									path: String(path),
									cause: "Unknown test file",
								}),
							)
						: Effect.succeed(content);
				},
			})),
		).pipe(Layer.provide(TextFiles.layer));
		const { pages, fetch } = fetchPages(
			200,
			loadAaEvalPages(
				new Map([
					["frontierphysics", "physics.html"],
					["aa-briefcase", "briefcase.html"],
				]),
			),
			files,
		);
		expect(await pages).toEqual(
			new Map([
				["frontierphysics", "<html>physics</html>"],
				["aa-briefcase", "<html>briefcase</html>"],
			]),
		);
		expect(fetch).not.toHaveBeenCalled();
	});
});

describe("model page loader", () => {
	it("reads each family from its own release's page, once", async () => {
		// A catalog id can name another release (`step-5`) or redirect
		// (`nvidia-nemotron-3-ultra-550b-a55b`); the family is the page.
		const { pages, fetch } = fetchPages(
			200,
			loadAaPages(
				["step-5-preview", "nemotron-3-ultra-550b-a55b", "step-5-preview"],
				[],
			),
		);
		await pages;
		expect(
			fetch.mock.calls.map(([url]) => (url instanceof URL ? url.href : url)),
		).toEqual([
			"https://artificialanalysis.ai/models/nemotron-3-ultra-550b-a55b",
			"https://artificialanalysis.ai/models/step-5-preview",
		]);
	});
});
