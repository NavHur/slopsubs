// Fetches the AA pages import-benchmarks and import-aa-evals read: one model
// page per plan-covered family, and one page per eval.

import { Effect } from "effect";
import { AA_EVAL_INDEX } from "../src/domain/aa-eval-index.ts";
import { AA_EVAL_IDS } from "../src/domain/enums.ts";
import type { AaEvalId } from "../src/domain/eval-units.ts";
import { TextFiles } from "./effects/files.ts";
import { getText } from "./effects/http.ts";

const MODEL_PAGE = "https://artificialanalysis.ai/models/";
const EVAL_PAGE = "https://artificialanalysis.ai/evaluations/";

/** Pages fetched at once, to stay a polite client. */
const PARALLEL_FETCHES = 4;

const HEADERS = { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64)" };

/** Cached HTML when paths are given, otherwise fetch up to four pages at once. */
function loadPages(
	urls: readonly string[],
	paths: readonly string[],
	fetchOptions: { rejectRedirects?: boolean } = {},
) {
	return Effect.gen(function* () {
		const files = yield* TextFiles;
		if (paths.length)
			return yield* Effect.forEach(paths, (path) => files.read(path), {
				concurrency: PARALLEL_FETCHES,
			});
		return yield* Effect.forEach(
			urls,
			(url) => getText(url, { headers: HEADERS, ...fetchOptions }),
			{ concurrency: PARALLEL_FETCHES },
		);
	});
}

/** The model pages' HTML, one per family, or the cached copies at `paths`.
 * A family is AA's release slug, which is also its page: `/models/gemini-4-neon`
 * carries every `gemini-4-neon-*` effort. A model slug is not: AA can give one
 * to another release (Step 5 took `step-5` from Step 5 Preview) or redirect it
 * to its release's page. */
export function loadAaPages(
	families: Iterable<string>,
	paths: readonly string[],
) {
	return loadPages(
		[...new Set(families)].toSorted().map((family) => MODEL_PAGE + family),
		paths,
	);
}

/** The eval pages' HTML, by the eval each is fetched for, or the cached
 * copies `cached` names. An eval page's slug can change: require a direct 200
 * so a redirect fails. */
export function loadAaEvalPages(cached: ReadonlyMap<AaEvalId, string>) {
	const evalIds = cached.size ? [...cached.keys()] : AA_EVAL_IDS;
	return loadPages(
		evalIds.map((evalId) => EVAL_PAGE + AA_EVAL_INDEX[evalId].page),
		[...cached.values()],
		{ rejectRedirects: true },
	).pipe(
		Effect.map(
			(pages) => new Map(evalIds.map((evalId, i) => [evalId, pages[i]])),
		),
	);
}
